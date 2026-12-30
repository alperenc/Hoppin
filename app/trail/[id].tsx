import { useLocalSearchParams } from 'expo-router';
import { TrailDetailPanel } from '@/src/components/TrailDetailPanel';

export default function TrailDetailRoute() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const trailId = Array.isArray(id) ? id[0] : id;
  return <TrailDetailPanel key={trailId} trailId={trailId}/>;
}
