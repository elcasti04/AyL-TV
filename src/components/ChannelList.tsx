
import { useState } from "react";
import type { Channel } from "../types/channel";

interface ChannelListProps {
    channels: Channel[];
    onSelectChannel: (channel: Channel) => void;
    selectedChannel: Channel | null;
}

export const ListCh = ({
    channels,
    onSelectChannel,
    selectedChannel
}: ChannelListProps) => {

    const [search, setSearch] = useState("");

    const filteredChannels = channels.filter((channel) =>
        channel.name.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <section className="channels-section">

            <h2>Canales disponibles</h2>

            <label className="search">
                <input
                    type="text"
                    placeholder="Buscar canales..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
                <span>⌕</span>
            </label>

            <div className="channels">
                {filteredChannels.map((ch) => (
                    <button
                        key={ch.id}
                        className={`channel-card ${
                            selectedChannel?.id === ch.id ? "active" : ""
                        }`}
                        onClick={() => onSelectChannel(ch)}
                    >
                        <span>{ch.name}</span>
                        <small>{ch.category}</small>
                    </button>
                ))}

                {filteredChannels.length === 0 && (
                    <p>No se encontraron canales.</p>
                )}
            </div>

        </section>
    );
};
