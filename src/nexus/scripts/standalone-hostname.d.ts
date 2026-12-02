type ResolvedHostnameAddress = {
  address: string;
  family: number;
};

type SelectStandaloneHostnameOptions = {
  canBindIpv6?: () => Promise<boolean>;
  resolveHostname?: (hostname: string) => Promise<ResolvedHostnameAddress[]>;
  authUrl?: string;
};

export function selectStandaloneHostname(
  configuredHostname: string | undefined,
  options?: SelectStandaloneHostnameOptions
): Promise<string>;
