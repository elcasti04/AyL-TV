
import type { Channel } from "../types/channel";

const PLAYLIST_URL =
    "https://iptv-org.github.io/iptv/languages/spa.m3u";

export const getChannels = async (): Promise<Channel[]> => {

    const response = await fetch(PLAYLIST_URL);

    if (!response.ok) {
        throw new Error("No se pudo obtener la lista de canales");
    }

    const content = await response.text();
    const lines = content.split(/\r?\n/);

    const channels: Channel[] = [];

    let currentInfo = "";

    for (const line of lines) {

        const value = line.trim();

        if (value.startsWith("#EXTINF:")) {
            currentInfo = value;
            continue;
        }

        if (value.startsWith("#") || !value || !currentInfo) {
            continue;
        }

        const getAttribute = (attribute: string) => {
            const match = currentInfo.match(
                new RegExp(`${attribute}="([^"]*)"`)
            );

            return match?.[1] || "";
        };

        const name = currentInfo.split(",").pop()?.trim() || "Canal";

        channels.push({
            id: channels.length + 1,
            name,
            link: value,
            embedUrl: null,
            logo: getAttribute("tvg-logo"),
            category: getAttribute("group-title") || "General",
            country: getAttribute("tvg-country"),
            language: getAttribute("tvg-language")
        });

        currentInfo = "";
    }

    return channels;
};
