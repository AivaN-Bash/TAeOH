export type SongCategory = 'taeoh' | 'cover' | 'collab' | 'original'

export interface Song {
  id: number
  title: string
  artist: string
  duration: string
  youtubeId: string
  coverUrl: string
  categories: SongCategory[]
  releaseYear?: number
  releaseDate?: string
  featured?: boolean
  displayOrder?: number
  createdAt?: string
}

export type MerchCategory =
  | 'Collectibles'
  | 'Badges'
  | 'Cards & Prints'
  | 'Acrylic'
  | 'Apparel'
  | 'Stickers'
  | 'Keychains'
  | 'Digital'
  | 'Bundles'

export interface MerchItem {
  id: number
  name: string
  editionLabel: string
  category?: string
  description: string
  price: string
  status: 'AVAILABLE' | 'PRE_ORDER' | 'LIMITED' | 'COMING_SOON' | 'SOLD_OUT'
  imageUrl: string
  googleFormUrl: string
  featured?: boolean
  displayOrder?: number
}

export interface AuthResponse {
  token: string
  username: string
  role: string
}

export interface CreateSongPayload {
  title: string
  artist: string
  duration: string
  youtubeId: string
  coverUrl: string
  categories: SongCategory[]
  releaseYear?: number
  releaseDate?: string
  featured?: boolean
  displayOrder?: number
  createdAt?: string
}

export interface CreateMerchPayload {
  name: string
  editionLabel: string
  category?: string
  description: string
  price: string
  status: MerchItem['status']
  imageUrl: string
  googleFormUrl: string
  featured?: boolean
  displayOrder?: number
}
