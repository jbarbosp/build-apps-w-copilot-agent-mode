import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';
import { CapabilityCard } from './CapabilityCard.js';

type LeaderboardEntry = {
  teamName: string;
  totalPoints: number;
  rank: number;
};

export default function Leaderboard() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getJson<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard')
      .then((data) => setEntries(data.leaderboard))
      .catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : 'Unable to load leaderboard'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <CapabilityCard title="Leaderboard" description="Compare team point totals." loading={loading} error={error}>
      {entries.length === 0
        ? <p>No leaderboard scores are available.</p>
        : <ol className="list-group list-group-numbered">
            {entries.map((entry) => (
              <li className="list-group-item d-flex justify-content-between" key={`${entry.rank}-${entry.teamName}`}>
                <strong>{entry.teamName}</strong>
                <span>{entry.totalPoints} points</span>
              </li>
            ))}
          </ol>}
    </CapabilityCard>
  );
}
