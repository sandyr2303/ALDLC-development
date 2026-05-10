import fp from 'fastify-plugin';
import { FastifyInstance } from 'fastify';
import {
  SecretsManagerClient,
  GetSecretValueCommand,
  GetSecretValueCommandOutput,
} from '@aws-sdk/client-secrets-manager';
import { config } from '../config.js';
import { VaultError } from '../types/errors.js';

export interface SecretsClient {
  getSecret(key: string): Promise<string>;
  getSecretJson<T extends Record<string, unknown>>(key: string): Promise<T>;
}

declare module 'fastify' {
  interface FastifyInstance {
    secrets: SecretsClient;
  }
}

// ── HashiCorp Vault client ────────────────────────────────────────────────────

interface VaultKvResponse {
  data: {
    data: Record<string, string>;
  };
}

class HashiCorpVaultClient implements SecretsClient {
  private readonly baseUrl: string;
  private readonly namespace: string;
  private token: string;

  constructor(addr: string, token: string, namespace: string) {
    this.baseUrl = addr;
    this.token = token;
    this.namespace = namespace;
  }

  async getSecret(key: string): Promise<string> {
    const json = await this.getSecretJson<Record<string, string>>(key);
    const val = json['value'];
    if (val === undefined) {
      throw new VaultError(`Secret '${key}' found but has no 'value' field`);
    }
    return val;
  }

  async getSecretJson<T extends Record<string, unknown>>(key: string): Promise<T> {
    const url = `${this.baseUrl}/v1/${this.namespace}/data/${key}`;
    const response = await fetch(url, {
      headers: {
        'X-Vault-Token': this.token,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new VaultError(
        `Vault responded with ${response.status} for secret '${key}': ${await response.text()}`,
      );
    }

    const body = (await response.json()) as VaultKvResponse;
    return body.data.data as unknown as T;
  }

  async renewToken(): Promise<void> {
    const url = `${this.baseUrl}/v1/auth/token/renew-self`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'X-Vault-Token': this.token },
    });
    if (!response.ok) {
      throw new VaultError(`Failed to renew Vault token: ${response.status}`);
    }
  }
}

// ── AWS Secrets Manager client ────────────────────────────────────────────────

class AwsSecretsManagerClient implements SecretsClient {
  private readonly client: SecretsManagerClient;
  private readonly prefix: string;

  constructor(region: string, prefix: string) {
    this.client = new SecretsManagerClient({ region });
    this.prefix = prefix;
  }

  async getSecret(key: string): Promise<string> {
    const secretId = `${this.prefix}/${key}`;
    const command = new GetSecretValueCommand({ SecretId: secretId });
    let output: GetSecretValueCommandOutput;
    try {
      output = await this.client.send(command);
    } catch (err) {
      throw new VaultError(
        `AWS Secrets Manager failed for '${secretId}': ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    const value = output.SecretString;
    if (value === undefined) {
      throw new VaultError(`Secret '${secretId}' has no string value (may be binary)`);
    }
    return value;
  }

  async getSecretJson<T extends Record<string, unknown>>(key: string): Promise<T> {
    const raw = await this.getSecret(key);
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new VaultError(`Secret '${key}' is not valid JSON`);
    }
  }
}

// ── Plugin ────────────────────────────────────────────────────────────────────

async function vaultPlugin(fastify: FastifyInstance): Promise<void> {
  let client: SecretsClient;

  if (config.VAULT_TOKEN !== undefined) {
    fastify.log.info('Using HashiCorp Vault for secrets');
    client = new HashiCorpVaultClient(config.VAULT_ADDR, config.VAULT_TOKEN, config.VAULT_NAMESPACE);
  } else {
    fastify.log.info('Using AWS Secrets Manager for secrets');
    client = new AwsSecretsManagerClient(config.AWS_REGION, config.AWS_SECRETS_PREFIX);
  }

  fastify.decorate('secrets', client);
  fastify.log.info('Secrets client initialized');
}

export default fp(vaultPlugin, {
  name: 'vault',
});
