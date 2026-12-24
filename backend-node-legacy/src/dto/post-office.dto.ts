export interface PostOfficeDto {
  id: string;
  country: string;
  zipCode: string;
  name: string;
  street?: string;
  city?: string;
  municipality?: string;
  province?: string;
  lat?: number;
  lon?: number;
}

export interface CreatePostOfficeDto {
  zipCode?: string;
  name?: string;
  country?: string;
  street?: string;
  city?: string;
  municipality?: string;
  province?: string;
  lat?: number;
  lon?: number;
}

export type UpdatePostOfficeDto = CreatePostOfficeDto;
