
import { useEffect, useState } from 'react';
import './App.css';

import { Home } from './page/Home';
import { Header } from './components/header';
import { ListCh } from './components/ChannelList';

import { getChannels } from './services/iptv';
import type { Channel } from './types/channel';

function App() {
    const [channels, setChannels] = useState<Channel[]>([]);
    const [selectedChannel, setSelectedChannel] =
        useState<Channel | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const loadChannels = async () => {
            try {
                const data = await getChannels();

                setChannels(data);
                setSelectedChannel(data[0] ?? null);

            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : 'Error al cargar los canales'
                );
            } finally {
                setLoading(false);
            }
        };

        loadChannels();
    }, []);

    return (
        <>
            <Header />

            <main>
                {loading ? (
                    <p className="loading-message">
                        Cargando canales...
                    </p>
                ) : error ? (
                    <p className="error-message">
                        {error}
                    </p>
                ) : (
                    <div className="tv-layout">

                        <ListCh
                            channels={channels}
                            selectedChannel={selectedChannel}
                            onSelectChannel={setSelectedChannel}
                        />

                        <Home
                            selectedChannel={selectedChannel}
                        />

                    </div>
                )}
            </main>
        </>
    );
}

export default App;
