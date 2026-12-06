import { OriginalsScreen } from "../screen";

export default function OriginalsListPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  return <OriginalsScreen view="list" searchParams={searchParams} />;
}
