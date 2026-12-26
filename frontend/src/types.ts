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

export type MerchCategory = string

export type MerchStatus = 'AVAILABLE' | 'PRE_ORDER' | 'LIMITED' | 'COMING_SOON' | 'SOLD_OUT'

export interface MerchItem {
  id: number
  name: string
  editionLabel: string
  category?: string
  categories?: MerchCategory[]
  description: string
  price: string
  status: MerchStatus
  statuses?: MerchStatus[]
  imageUrl: string
  googleFormUrl: string
  featured?: boolean
  isDraft?: boolean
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
  categories?: MerchCategory[]
  description: string
  price: string
  status: MerchStatus
  statuses?: MerchStatus[]
  imageUrl: string
  googleFormUrl: string
  featured?: boolean
  isDraft?: boolean
  displayOrder?: number
}

export type GalleryImageFit = 'cover' | 'contain'
export type GalleryCardSize = 'auto' | 'wide' | 'compact'
export type GalleryFrameTone = 'auto' | 'white' | 'black'

export interface GalleryItem {
  id: string
  title: string
  artist: string
  artistUrl?: string
  description: string
  imageUrl: string
  imageFit?: GalleryImageFit
  focusX?: number
  focusY?: number
  imageScale?: number
  cardSize?: GalleryCardSize
  frameTone?: GalleryFrameTone
  displayOrder?: number
  createdAt?: string
  updatedAt?: string
}

export type GalleryItemPayload = {
  title: string
  artist: string
  artistUrl?: string
  description: string
  imageUrl: string
  imageFit?: GalleryImageFit
  focusX?: number
  focusY?: number
  imageScale?: number
  cardSize?: GalleryCardSize
  frameTone?: GalleryFrameTone
}
