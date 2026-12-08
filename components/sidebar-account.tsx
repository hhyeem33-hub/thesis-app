import { connection } from "next/server";
import { LogIn, LogOut, Monitor, UserRound } from "lucide-react";
import { exitGuest, localSignedInEmail, signOut } from "@/app/auth-actions";
import { ConnectionsPopup } from "@/components/connections-popup";
import { currentUser, isGuest } from "@/lib/auth";
import { checkFour } from "@/lib/connections";
import { ONLINE } from "@/lib/online";

// 사이드바 아래: 누구로 쓰는지 + 연결 상태(옵시디언·드라이브·KCI·AI) + 로그아웃
// 연결 상태는 실제로 확인한 결과다 (lib/connections.ts, 5분 동안 기억, 계정마다 따로). 누르면 팝업(components/connections-popup.tsx).

export async function SidebarAccount() {
  await connection();
  const [user, dots, guest, localEmail] = await Promise.all([currentUser(), checkFour().catch(() => []), isGuest(), localSignedInEmail()]);
  return (
    <div className="flex flex-col gap-2 px-1 py-1 text-xs group-data-[collapsible=icon]:hidden">
      <div className="flex items-center gap-2">
        {ONLINE ? <UserRound className="size-4 shrink-0 text-primary" /> : <Monitor className="size-4 shrink-0 text-primary" />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" title={user?.email}>
            {ONLINE ? (guest ? "둘러보기 모드" : user?.email || "로그인 안 됨") : localEmail || "내 컴퓨터"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {ONLINE
              ? guest
                ? "만든 사람의 자료 · 볼 수만 있어요"
                : user?.isOwner
                  ? "앱 주인 계정"
                  : "내 자료는 나만 봐요"
              : "내 컴퓨터 · 자료는 이 컴퓨터에 저장"}
          </p>
        </div>
      </div>
      {/* 연결 상태: 누르면 팝업(서비스·상태·마지막 확인·하는 일·다시 확인) */}
      <ConnectionsPopup initial={dots} online={ONLINE} />
      {guest && (
        <form action={exitGuest}>
          <button
            type="submit"
            className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
          >
            <LogIn className="size-3.5" />
            로그인하러 가기
          </button>
        </form>
      )}
      {((ONLINE && user) || localEmail) && (
        <form action={signOut}>
          <button
            type="submit"
            className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
          >
            <LogOut className="size-3.5" />
            로그아웃
          </button>
        </form>
      )}
    </div>
  );
}

export function SidebarAccountSkeleton() {
  return <div className="h-20 animate-pulse rounded-md bg-sidebar-accent/60 group-data-[collapsible=icon]:hidden" />;
}
