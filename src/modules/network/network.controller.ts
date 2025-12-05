import {
  Controller,
  Post,
  Body,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { NetworkService } from './network.service';
import { DnsLookupDto } from './dto/dns-lookup.dto';
import { WhoisLookupDto } from './dto/whois-lookup.dto';
import { RedirectCheckerDto } from './dto/redirect-checker.dto';

@ApiTags('Network')
@Controller('network')
export class NetworkController {
  constructor(private readonly networkService: NetworkService) {}

  @Post('dns-lookup')
  @AllowAnonymous()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Perform DNS lookup for a domain' })
  @ApiResponse({
    status: 200,
    description: 'DNS lookup successful',
  })
  @ApiBody({ type: DnsLookupDto })
  async dnsLookup(@Body() dto: DnsLookupDto) {
    return this.networkService.dnsLookup(dto.domain, dto.type);
  }

  @Post('whois')
  @AllowAnonymous()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Perform WHOIS lookup for a domain' })
  @ApiResponse({
    status: 200,
    description: 'WHOIS lookup successful',
  })
  @ApiBody({ type: WhoisLookupDto })
  async whoisLookup(@Body() dto: WhoisLookupDto) {
    return this.networkService.whoisLookup(dto.domain);
  }

  @Post('redirect-checker')
  @AllowAnonymous()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check URL redirects' })
  @ApiResponse({
    status: 200,
    description: 'Redirect check successful',
  })
  @ApiBody({ type: RedirectCheckerDto })
  async redirectChecker(@Body() dto: RedirectCheckerDto) {
    return this.networkService.redirectChecker(
      dto.url,
      dto.maxRedirects || 10,
    );
  }
}

