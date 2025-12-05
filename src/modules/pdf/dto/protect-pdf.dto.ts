import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  MinLength,
  MaxLength,
} from 'class-validator';

export class ProtectPdfDto {
  @ApiProperty({
    description:
      'User password - required to open/view the PDF. Leave empty for no restriction.',
    example: 'viewerpass123',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(128)
  userPassword?: string;

  @ApiProperty({
    description:
      'Owner password - required to edit/modify the PDF and change permissions.',
    example: 'ownerpass456',
    minLength: 1,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  ownerPassword: string;

  @ApiPropertyOptional({
    description: 'Allow printing the PDF',
    example: true,
    default: true,
  })
  @IsBoolean()
  @IsOptional()
  allowPrinting?: boolean = true;

  @ApiPropertyOptional({
    description: 'Allow copying text from the PDF',
    example: true,
    default: true,
  })
  @IsBoolean()
  @IsOptional()
  allowCopying?: boolean = true;

  @ApiPropertyOptional({
    description: 'Allow modifying the PDF',
    example: false,
    default: false,
  })
  @IsBoolean()
  @IsOptional()
  allowModifying?: boolean = false;

  @ApiPropertyOptional({
    description: 'Allow adding annotations to the PDF',
    example: true,
    default: true,
  })
  @IsBoolean()
  @IsOptional()
  allowAnnotations?: boolean = true;
}
