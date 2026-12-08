const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const isLocalHost = (host: string): boolean => LOCAL_HOSTS.includes(host);

export interface JoinUrlOptions {
  location: Pick<Location, 'protocol' | 'hostname' | 'port'>;
  code: string | null;
  // VITE_HOST_IP, puis l'hôte de VITE_SERVER_URL : un téléphone ne joint pas « localhost ».
  configuredHost?: string;
  serverUrl?: string;
}

// Adresse du QR code : la manette de la même origine, avec le code du salon.
export function controllerJoinUrl({ location, code, configuredHost, serverUrl }: JoinUrlOptions) {
  const { protocol, hostname, port } = location;
  const serverHost = serverUrl ? new URL(serverUrl).hostname : undefined;
  const host =
    configuredHost ??
    (!isLocalHost(hostname)
      ? hostname
      : serverHost && !isLocalHost(serverHost)
        ? serverHost
        : hostname);
  const room = code ? `?room=${code}` : '';
  return `${protocol}//${host}${port ? ':' + port : ''}/controller/${room}`;
}
