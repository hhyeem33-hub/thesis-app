import { OriginalsScreen } from "./screen";

export default function OriginalsPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  return <OriginalsScreen view="link" searchParams={searchParams} />;
}
