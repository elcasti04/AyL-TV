
export interface Channel {
    id: number;
    name: string;
    link: string;
    embedUrl: string | null;
    logo?: string;
    category: string;
    country?: string;
    language?: string;
}
