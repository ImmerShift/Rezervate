// Reads a web address that a person typed. It reaches only public addresses of the internet, so nobody can
// use it to read this server or its private network.
import { lookup as dnsLookup } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { assertNoOpenTransaction } from '@rezervate/db';

const blocked = new BlockList();
for (const [address, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blocked.addSubnet(address, bits, 'ipv4');
}
// Of IPv6, only the public range passes. These parts of it are special or can hold an IPv4 address.
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
for (const [address, bits] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const) {
  blocked.addSubnet(address, bits, 'ipv6');
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  return family === 6 && publicV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

export class UnsafeAddressError extends Error {}

/** Throws for an address that a scan must not open. The host name is checked again when it resolves. */
export function checkAddress(address: URL): URL {
  const host = address.hostname.replace(/^\[|\]$/g, '');
  if (
    !['http:', 'https:'].includes(address.protocol) ||
    address.username ||
    address.password ||
    address.port !== '' ||
    (isIP(host) ? !isPublicAddress(host) : !host.includes('.'))
  ) {
    throw new UnsafeAddressError('This address is not a public website.');
  }
  return address;
}

/**
 * Gives a connection only public addresses. The check runs on the address that the connection uses, so a
 * name cannot point somewhere else after the check.
 */
export const publicLookup =
  (resolve: typeof dnsLookup = dnsLookup): LookupFunction =>
  (hostname, options, callback) => {
    resolve(hostname, { ...options, all: true }, (error, found) => {
      if (error) return callback(error, '');
      if (!found.length || !found.every(({ address }) => isPublicAddress(address))) {
        return callback(new UnsafeAddressError('This address is not a public website.'), '');
      }
      if (options.all) return (callback as (error: null, all: typeof found) => void)(null, found);
      callback(null, found[0]?.address as string, found[0]?.family);
    });
  };

export interface Page {
  status: number;
  /** The content type, in small letters. */
  type: string;
  body: Buffer;
  /** The address after each redirect. */
  url: URL;
}

interface Answer {
  status: number;
  type: string;
  location?: string | undefined;
  body: Buffer;
}
export type Send = (address: URL, maxBytes: number, signal: AbortSignal) => Promise<Answer>;

const sendOnce: Send = (address, maxBytes, signal) =>
  new Promise((done, failed) => {
    const open = address.protocol === 'https:' ? httpsRequest : httpRequest;
    const headers = { 'user-agent': 'Mozilla/5.0 (compatible; RezervateScan/1.0)', 'accept-encoding': 'identity' };
    const request = open(address, { headers, lookup: publicLookup(), signal, agent: false }, (response) => {
      const parts: Buffer[] = [];
      let size = 0;
      response.on('data', (part: Buffer) => {
        size += part.length;
        if (size > maxBytes) request.destroy(new Error('The file is too large.'));
        else parts.push(part);
      });
      response.on('error', failed);
      response.on('end', () =>
        done({
          status: response.statusCode ?? 0,
          type: String(response.headers['content-type'] ?? '').toLowerCase(),
          location: response.headers.location,
          body: Buffer.concat(parts),
        }),
      );
    });
    request.on('error', failed);
    request.end();
  });

/** Follows at most 4 redirects and checks each address. */
export async function safeGet(address: URL, maxBytes: number, signal: AbortSignal, send = sendOnce): Promise<Page> {
  assertNoOpenTransaction('A website read');
  let url = address;
  for (let hop = 0; hop <= 4; hop += 1) {
    const answer = await send(checkAddress(url), maxBytes, signal);
    if (answer.status < 300 || answer.status >= 400 || !answer.location) {
      return { status: answer.status, type: answer.type, body: answer.body, url };
    }
    url = new URL(answer.location, url);
  }
  throw new Error('Too many redirects.');
}
