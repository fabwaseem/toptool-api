export interface AudioConversionOptions {
  format: string;
  bitrate?: string;
  sampleRate?: string;
  channels?: number;
  normalize?: boolean;
  removeSilence?: boolean;
  fadeIn?: number;
  fadeOut?: number;
  startTime?: number;
  duration?: number;
}

export interface VideoConversionOptions {
  format: string;
  quality?: string;
  bitrate?: string;
  resolution?: string;
  fps?: number;
  startTime?: number;
  duration?: number;
}

