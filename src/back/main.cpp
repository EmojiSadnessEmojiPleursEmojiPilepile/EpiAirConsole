#include "httplib.h"

#include <arpa/inet.h>
#include <sys/socket.h>
#include <unistd.h>

#include <chrono>
#include <cstdlib>
#include <iostream>
#include <mutex>
#include <sstream>
#include <string>
#include <vector>

using Clock = std::chrono::steady_clock;

struct Player {
    int id;
    std::string name;
    Clock::time_point lastSeen;
};

struct Message {
    int id;
    std::string name;
    std::string text;
};

static std::mutex mtx;
static std::vector<Player> players;
static std::vector<Message> messages;
static int nextPlayerId = 1;
static int nextMessageId = 1;

static std::string jsonEscape(const std::string &s) {
    std::ostringstream o;
    for (unsigned char c : s) {
        switch (c) {
            case '"': o << "\\\""; break;
            case '\\': o << "\\\\"; break;
            case '\n': o << "\\n"; break;
            case '\r': o << "\\r"; break;
            case '\t': o << "\\t"; break;
            default:
                if (c < 0x20) {
                    char buf[8];
                    snprintf(buf, sizeof buf, "\\u%04x", c);
                    o << buf;
                } else {
                    o << c;
                }
        }
    }
    return o.str();
}

// Trouve l'IP locale (celle utilisée pour sortir sur le réseau).
static std::string localIP() {
    int s = socket(AF_INET, SOCK_DGRAM, 0);
    if (s < 0) return "127.0.0.1";
    sockaddr_in a{};
    a.sin_family = AF_INET;
    a.sin_port = htons(53);
    inet_pton(AF_INET, "8.8.8.8", &a.sin_addr);
    std::string ip = "127.0.0.1";
    if (connect(s, (sockaddr *)&a, sizeof a) == 0) {  // UDP : aucun paquet envoyé
        sockaddr_in n{};
        socklen_t l = sizeof n;
        if (getsockname(s, (sockaddr *)&n, &l) == 0) {
            char buf[INET_ADDRSTRLEN];
            inet_ntop(AF_INET, &n.sin_addr, buf, sizeof buf);
            ip = buf;
        }
    }
    close(s);
    return ip;
}

static std::string clip(std::string s, size_t max) {
    if (s.size() > max) s.resize(max);
    return s;
}

static void json(httplib::Response &res, const std::string &body, int status = 200) {
    res.status = status;
    res.set_header("Cache-Control", "no-store");
    res.set_content(body, "application/json; charset=utf-8");
}

int main(int argc, char **argv) {
    int port = argc > 1 ? std::atoi(argv[1]) : 8080;
    std::string ip = argc > 2 ? argv[2] : localIP();
    std::string baseUrl = "http://" + ip + ":" + std::to_string(port);

    httplib::Server svr;

    // Pages statiques (build Expo web)
    svr.set_mount_point("/", "./dist");

    // URL à encoder dans le QR code
    svr.Get("/api/info", [&](const httplib::Request &, httplib::Response &res) {
        json(res, "{\"url\":\"" + jsonEscape(baseUrl) + "\"}");
    });

    // Rejoindre le lobby
    svr.Post("/api/join", [](const httplib::Request &req, httplib::Response &res) {
        std::string name = clip(req.get_param_value("name"), 24);
        if (name.empty()) return json(res, "{\"error\":\"nom vide\"}", 400);

        std::lock_guard<std::mutex> lock(mtx);
        int id = nextPlayerId++;
        players.push_back({id, name, Clock::now()});
        json(res, "{\"id\":" + std::to_string(id) + "}");
    });

    // Envoyer un texte
    svr.Post("/api/message", [](const httplib::Request &req, httplib::Response &res) {
        int id = std::atoi(req.get_param_value("id").c_str());
        std::string text = clip(req.get_param_value("text"), 280);
        if (text.empty()) return json(res, "{\"error\":\"texte vide\"}", 400);

        std::lock_guard<std::mutex> lock(mtx);
        for (auto &p : players) {
            if (p.id == id) {
                p.lastSeen = Clock::now();
                messages.push_back({nextMessageId++, p.name, text});
                if (messages.size() > 200) messages.erase(messages.begin());
                return json(res, "{\"ok\":true}");
            }
        }
        json(res, "{\"error\":\"joueur inconnu\"}", 403);
    });

    // État du lobby (appelé en boucle : sert aussi de "heartbeat")
    svr.Get("/api/state", [](const httplib::Request &req, httplib::Response &res) {
        int id = std::atoi(req.get_param_value("id").c_str());
        int since = std::atoi(req.get_param_value("since").c_str());
        auto now = Clock::now();

        std::lock_guard<std::mutex> lock(mtx);

        // heartbeat + suppression des joueurs inactifs (> 10 s)
        for (auto it = players.begin(); it != players.end();) {
            if (it->id == id) it->lastSeen = now;
            if (now - it->lastSeen > std::chrono::seconds(10) && it->id != id)
                it = players.erase(it);
            else
                ++it;
        }

        std::ostringstream o;
        o << "{\"players\":[";
        for (size_t i = 0; i < players.size(); ++i) {
            if (i) o << ",";
            o << "\"" << jsonEscape(players[i].name) << "\"";
        }
        o << "],\"messages\":[";
        bool first = true;
        for (auto &m : messages) {
            if (m.id <= since) continue;
            if (!first) o << ",";
            first = false;
            o << "{\"id\":" << m.id << ",\"name\":\"" << jsonEscape(m.name)
              << "\",\"text\":\"" << jsonEscape(m.text) << "\"}";
        }
        o << "]}";
        json(res, o.str());
    });

    std::cout << "Lobby : " << baseUrl << "\n";
    std::cout << "Écran hôte : ouvre cette adresse dans un navigateur.\n";
    if (!svr.listen("0.0.0.0", port)) {
        std::cerr << "Impossible d'écouter sur le port " << port << "\n";
        return 1;
    }
}