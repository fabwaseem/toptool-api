import { Injectable, BadRequestException } from '@nestjs/common';
import * as dns from 'dns';
import * as https from 'https';
import * as http from 'http';
import { promisify } from 'util';

const resolve4 = promisify(dns.resolve4);
const resolve6 = promisify(dns.resolve6);
const resolveMx = promisify(dns.resolveMx);
const resolveTxt = promisify(dns.resolveTxt);
const resolveCname = promisify(dns.resolveCname);

@Injectable()
export class NetworkService {
  async dnsLookup(domain: string, type: string = 'A') {
    if (!domain || !this.isValidDomain(domain)) {
      throw new BadRequestException('Invalid domain name');
    }

    try {
      const results: any = { domain, type, records: [] };

      switch (type.toUpperCase()) {
        case 'A':
          results.records = await resolve4(domain);
          break;
        case 'AAAA':
          results.records = await resolve6(domain);
          break;
        case 'MX':
          results.records = await resolveMx(domain);
          break;
        case 'TXT':
          results.records = await resolveTxt(domain);
          break;
        case 'CNAME':
          results.records = await resolveCname(domain);
          break;
        default:
          throw new BadRequestException(`Unsupported DNS record type: ${type}`);
      }

      return results;
    } catch (error: any) {
      throw new BadRequestException(
        `DNS lookup failed: ${error.message || 'Unknown error'}`,
      );
    }
  }

  async whoisLookup(domain: string) {
    if (!domain || !this.isValidDomain(domain)) {
      throw new BadRequestException('Invalid domain name');
    }

    // Note: This is a basic implementation
    // For production, you'd want to use a proper WHOIS library or service
    return {
      domain,
      message:
        'WHOIS lookup requires a proper WHOIS library. This is a placeholder implementation.',
      note: 'Consider using a WHOIS library like "whois" npm package',
    };
  }

  async redirectChecker(url: string, maxRedirects: number = 10) {
    if (!url || !this.isValidUrl(url)) {
      throw new BadRequestException('Invalid URL');
    }

    const redirects: Array<{ status: number; url: string }> = [];
    let currentUrl = url;
    let redirectCount = 0;

    return new Promise((resolve, reject) => {
      const checkRedirect = (urlToCheck: string) => {
        if (redirectCount >= maxRedirects) {
          reject(new BadRequestException('Too many redirects'));
          return;
        }

        const protocol = urlToCheck.startsWith('https') ? https : http;
        const request = protocol.get(urlToCheck, (response) => {
          redirects.push({
            status: response.statusCode || 0,
            url: urlToCheck,
          });

          if (
            response.statusCode &&
            response.statusCode >= 300 &&
            response.statusCode < 400 &&
            response.headers.location
          ) {
            redirectCount++;
            const nextUrl = new URL(
              response.headers.location,
              urlToCheck,
            ).toString();
            checkRedirect(nextUrl);
          } else {
            resolve({
              originalUrl: url,
              finalUrl: urlToCheck,
              redirectCount,
              redirects,
              finalStatus: response.statusCode || 0,
            });
          }
        });

        request.on('error', (error) => {
          reject(new BadRequestException(`Request failed: ${error.message}`));
        });

        request.setTimeout(10000, () => {
          request.destroy();
          reject(new BadRequestException('Request timeout'));
        });
      };

      checkRedirect(currentUrl);
    });
  }

  private isValidDomain(domain: string): boolean {
    const domainRegex =
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/i;
    return domainRegex.test(domain);
  }

  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }
}

