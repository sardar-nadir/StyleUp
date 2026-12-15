export interface PublicServiceDto {
  id: string;
  name: string;
  description: string | null;
  world: { slug: string; name: string };
  priceMinor: number;
  currency: string;
  durationMinutes: number;
}

export interface ServiceDto extends PublicServiceDto {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicProfessionalServiceDto extends PublicServiceDto {
  professional: { glowId: string; slug: string; displayName: string };
}
