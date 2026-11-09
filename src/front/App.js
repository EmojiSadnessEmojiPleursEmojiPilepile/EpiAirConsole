
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';

// Adresse du serveur C++
const SERVER = 'http://192.168.1.115:8080';

// --------------------------------------------------
// PING DIRECT DU SERVEUR
// --------------------------------------------------

async function pingServer() {
  try {
    const response = await fetch(`${SERVER}/`, {
      method: 'GET',
      cache: 'no-store',
    });

    return response.ok;
  } catch {
    return false;
  }
}

// --------------------------------------------------
// POST
// --------------------------------------------------

const post = (path, data) =>
  fetch(SERVER + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(data).toString(),
  }).then((r) => r.json());

// --------------------------------------------------
// HOOK LOBBY : PING + ACTUALISATION
// --------------------------------------------------

function useLobby(playerId = 0) {
  const [players, setPlayers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [online, setOnline] = useState(false);

  const since = useRef(0);

  useEffect(() => {
    let stop = false;
    let busy = false;

    const tick = async () => {
      if (busy || stop) return;

      busy = true;

      try {
        // Ping direct du serveur
        const ping = await pingServer();

        if (!ping) {
          if (!stop) setOnline(false);
          return;
        }

        // Récupération de l'état du lobby
        const response = await fetch(
          `${SERVER}/api/state?id=${playerId}&since=${since.current}`,
          { cache: 'no-store' }
        );

        if (!response.ok) {
          throw new Error('Serveur indisponible');
        }

        const data = await response.json();

        if (stop) return;

        setOnline(true);
        setPlayers(data.players || []);

        if (data.messages?.length) {
          since.current =
            data.messages[data.messages.length - 1].id;

          setMessages((previous) =>
            [...previous, ...data.messages].slice(-200)
          );
        }
      } catch {
        if (!stop) setOnline(false);
      } finally {
        busy = false;
      }
    };

    tick();

    const timer = setInterval(tick, 1000);

    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [playerId]);

  return { players, messages, online };
}

// --------------------------------------------------
// LISTE DES MESSAGES
// --------------------------------------------------

function MessageList({ messages, big }) {
  const ref = useRef(null);

  return (
    <FlatList
      ref={ref}
      data={messages}
      keyExtractor={(m) => String(m.id)}
      onContentSizeChange={() =>
        ref.current?.scrollToEnd({ animated: true })
      }
      renderItem={({ item }) => (
        <View style={s.msg}>
          <Text
            style={[
              s.msgName,
              big && { fontSize: 18 },
            ]}
          >
            {item.name}
          </Text>

          <Text
            style={[
              s.msgText,
              big && { fontSize: 22 },
            ]}
          >
            {item.text}
          </Text>
        </View>
      )}
      ListEmptyComponent={
        <Text style={s.muted}>
          Aucun message pour l'instant…
        </Text>
      }
    />
  );
}

// --------------------------------------------------
// ÉCRAN HÔTE
// --------------------------------------------------

function HostScreen() {
  const { players, messages, online } = useLobby(0);

  const { protocol, port } = window.location;
  const host = new URL(SERVER).hostname;

  const joinUrl =
    `${protocol}//${host}${port ? ':' + port : ''}/?mode=join`;

  return (
    <SafeAreaView style={s.screen}>
      <View style={s.hostRow}>
        <View style={s.left}>
          <Text style={s.title}>Lobby</Text>

          <View style={s.qrBox}>
            <QRCode value={joinUrl} size={240} />
          </View>

          <Text style={s.muted}>
            Scanne pour rejoindre
          </Text>

          <Text style={s.url}>
            {joinUrl}
          </Text>

          <Text style={[s.subtitle, { marginTop: 24 }]}>
            Joueurs ({players.length})
          </Text>

          <Text style={online ? s.connected : s.disconnected}>
            {online ? '● Serveur connecté' : '● Serveur déconnecté'}
          </Text>

          <View style={s.chips}>
            {players.map((p, i) => (
              <View key={i} style={s.chip}>
                <Text style={s.chipText}>{p}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={s.right}>
          <Text style={s.subtitle}>Messages</Text>

          <MessageList
            messages={messages}
            big
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// PAGE JOUEUR
// --------------------------------------------------

function PlayerScreen() {
  const [name, setName] = useState('');
  const [id, setId] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const { messages, online } = useLobby(id);

  // Rejoindre le lobby
  const join = async () => {
    if (!name.trim()) return;

    try {
      const data = await post('/api/join', {
        name: name.trim(),
      });

      if (data.id) {
        setId(data.id);
        setError('');
      } else {
        setError(data.error || 'Erreur');
      }
    } catch {
      setError('Serveur injoignable');
    }
  };

  // Envoyer un message
  const send = async () => {
    const t = text.trim();

    if (!t || !id) return;

    setText('');

    try {
      const data = await post('/api/message', {
        id,
        text: t,
      });

      if (data.error) {
        setError(data.error);
        setId(0);
      }
    } catch {
      setError('Envoi impossible');
    }
  };

  // Écran de connexion
  if (!id) {
    return (
      <SafeAreaView style={[s.screen, s.center]}>
        <Text style={s.title}>
          Rejoindre le lobby
        </Text>

        <TextInput
          style={s.input}
          placeholder="Ton pseudo"
          placeholderTextColor="#888"
          value={name}
          onChangeText={setName}
          maxLength={24}
          onSubmitEditing={join}
          autoFocus
        />

        <Pressable
          style={s.button}
          onPress={join}
        >
          <Text style={s.buttonText}>
            Entrer
          </Text>
        </Pressable>

        {!!error && (
          <Text style={s.error}>{error}</Text>
        )}
      </SafeAreaView>
    );
  }

  // Écran connecté
  return (
    <SafeAreaView style={s.screen}>
      <Text style={s.subtitle}>
        Connecté en tant que {name}
      </Text>

      <Text style={online ? s.connected : s.disconnected}>
        {online ? '● Connecté au serveur' : '● Hors ligne'}
      </Text>

      <View style={{ flex: 1 }}>
        <MessageList messages={messages} />
      </View>

      {!!error && (
        <Text style={s.error}>{error}</Text>
      )}

      <View style={s.sendRow}>
        <TextInput
          style={[s.input, {
            flex: 1,
            marginBottom: 0,
          }]}
          placeholder="Écris un texte…"
          placeholderTextColor="#888"
          value={text}
          onChangeText={setText}
          maxLength={280}
          onSubmitEditing={send}
        />

        <Pressable
          style={[s.button, { marginLeft: 8 }]}
          onPress={send}
        >
          <Text style={s.buttonText}>
            Envoyer
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// APPLICATION
// --------------------------------------------------

export default function App() {
  const isJoin =
    new URLSearchParams(window.location.search)
      .get('mode') === 'join';

  return isJoin ? <PlayerScreen /> : <HostScreen />;
}

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0f1220',
    padding: 16,
  },

  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  hostRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 24,
  },

  left: {
    width: 320,
    alignItems: 'center',
  },

  right: {
    flex: 1,
  },

  title: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '700',
    marginBottom: 16,
  },

  subtitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },

  muted: {
    color: '#8a90a8',
    marginTop: 8,
  },

  url: {
    color: '#6ea8ff',
    marginTop: 4,
    fontSize: 12,
  },

  qrBox: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
  },

  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },

  chip: {
    backgroundColor: '#23294a',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },

  chipText: {
    color: '#fff',
  },

  msg: {
    backgroundColor: '#1a1f38',
    padding: 10,
    borderRadius: 10,
    marginBottom: 8,
  },

  msgName: {
    color: '#6ea8ff',
    fontWeight: '700',
    fontSize: 13,
  },

  msgText: {
    color: '#fff',
    fontSize: 16,
  },

  input: {
    backgroundColor: '#1a1f38',
    color: '#fff',
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
    width: '100%',
    maxWidth: 400,
    fontSize: 16,
  },

  button: {
    backgroundColor: '#3b6cff',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },

  buttonText: {
    color: '#fff',
    fontWeight: '700',
  },

  sendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
  },

  error: {
    color: '#ff7b7b',
    marginVertical: 6,
  },

  connected: {
    color: '#4ade80',
    marginBottom: 8,
  },

  disconnected: {
    color: '#ff7b7b',
    marginBottom: 8,
  },
});
