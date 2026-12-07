@AGENTS.md

# 논문작업실 (thesis-app)

대학 과제로 만드는 로컬 웹앱. 학위논문 작업을 프로젝트 단위로 관리하고, AI 글쓰기 결과를 한국외대 학위논문 양식으로 출력한다.

- 기술 스택: Next.js (App Router, TypeScript) + Tailwind CSS + shadcn/ui (base-nova 스타일, Base UI 기반 → `asChild` 대신 `render` prop 사용)
- 화면에 보이는 모든 글자는 한국어로 작성한다.
- 사용자는 코딩 초보이므로 설명은 쉽게 한다.

## ⚠️ 절대 규칙: 옵시디언 보관함 보호

내 옵시디언 보관함에는 자료 260개가 있다. **절대 기존 파일을 수정하거나 지우지 말고, 새 폴더 안에서만 작업할 것.**

- 보관함 안의 기존 파일·폴더는 읽기만 한다. 이름 변경, 이동, 덮어쓰기, 삭제 모두 금지.
- 앱이 만드는 파일은 오직 앱이 새로 만든 프로젝트 폴더 안에만 쓴다.
- 폴더를 만들기 전에 같은 이름이 이미 있는지 확인하고, 있으면 덮어쓰지 말고 사용자에게 알린다.
- 구글 드라이브도 같은 원칙을 따른다 (기존 파일은 건드리지 않음).

## 요구사항

1. 디자인, 인터페이스 품질 고려
2. 프로젝트 생성 기반 — 이미 만든 프로젝트를 보여주는 히스토리 테이블
3. 프로젝트 생성 시 옵시디언, 구글 드라이브에 같은 이름의 폴더 생성
4. AI가 쓴 글은 구글 드라이브의 별도 폴더에 저장
5. 사용자 친화성, 편리성
6. 다른 사람이 내 앱을 직접 조작하는 시연이 가능해야 함
7. 대문(홈) 페이지에 사용법과 동작 흐름도
8. AI 글쓰기 결과를 한국외대 학위논문 양식의 hwpx로 출력 (hwpx 스킬 제작)

## 개발 순서

1. ✅ 빈 껍데기: Next.js + Tailwind + shadcn/ui, 사이드바(홈·프로젝트·설정), 각 화면 "준비 중"
2. ✅ 프로젝트 관리: 생성 창(이름 검사) + 히스토리 테이블, `data/projects.json`에 저장
3. ✅ 설정 화면: 옵시디언 보관함 경로, 구글 드라이브 경로 (`data/settings.json`, 없으면 자동 감지)
4. ✅ 옵시디언 연동: `<보관함>\논문작업실\<이름>\00_프로젝트 개요.md` 생성 (위 절대 규칙 준수)
5. ✅ 구글 드라이브 연동: 데스크톱 앱 폴더 `<내 드라이브>\논문작업실\<이름>\AI 작성글` 생성
6. ✅ AI 글쓰기: 앱에 AI 키를 넣지 않고 Claude Code 스킬로 처리. 프로젝트 표에 "AI 작성글"(hwpx 개수) 칸 + "AI 글쓰기 방법" 안내(명령 복사 버튼)
7. ✅ hwpx 스킬: `.claude/skills/hufs-thesis-hwpx/` (SKILL.md, `scripts/make_hwpx.py`, `references/sample-manuscript.json`)
8. ✅ 대문 페이지: 소개 + 사용법 3단계 + Mermaid 흐름도
9. 다듬기: 디자인·사용성 개선, 시연 준비 (처음 쓰는 사람도 조작할 수 있게)

## 코드 구조 메모

- **메뉴 5개 구조(2026-12-06, 교수님 피드백)**: 사이드바 = 대시보드·자료 수집·자료 분석·AI 집필·연구 설정 + 맨 위 프로젝트 고르기(`components/sidebar-project-picker.tsx` → `app/project-actions.ts` setCurrentProject, 쿠키 `cur_project`). 화면마다 `pickProject(projects, ?project=)`(`lib/current-project.ts`: 주소 → 쿠키 → 기본 프로젝트 → 첫째). 메뉴 안 탭은 `lib/sections.ts` SECTIONS(+`components/section-tabs.tsx`, 레이아웃에서 자동) — 수집: /sources/new(탭 KCI·구글 드라이브·옵시디언·링크(스크립트 붙여넣기)·엑셀·PDF)·/originals(원문 PDF 연결: 구글 로그인 또는 폴더 공유 링크 `lib/drive-list.ts`)·/originals/list(받을 원문 목록) / 분석: /sources(서가, 범위·출처·유형·연도·관련도)·/classify·/sources/stats(예전 대시보드 그래프)·/timeline·/viewer(원문 보기·공유)·/reviews / 집필: /write?step=outline(① 목차 `outline-studio.tsx`: AI 비평→내 의견→AI 수정→승인 = 연구 설정 목차로)·abstract·(장별 집필 = /write, 위에 ‘AI 초안 — 원문과 대조 후 사용’)·review(`review-panel.tsx`: 규칙+AI, 중복·계획형·근거 없음)·/final(학술지/학위논문 양식)·export·feedback(`feedback-panel.tsx`) / 설정: /research(주제·분석 기준·분량 `plan-settings.tsx`)·/projects·/connections·/settings·/guide. 서버 함수 `app/writing-step-actions.ts`. `ThesisDoc.outlinePlan·review·feedback·plan` 은 서버가 관리 → 편집기 저장(cleanDoc)·되돌리기가 덮어쓰지 않음. 분량 기준 `lib/writing.ts` PAGE_CHARS 1600(학술지)·TARGET_PAGES 20 · 학위논문은 `THESIS_PAGE_CHARS` 1570(외대 양식 A4·글 너비 150mm·10pt 자간 -11%·180% = 36줄, 원고를 줄 단위로 배치해 맞춤), `pageCharsOf(kind)`·`pagesOf(chars, kind)`·`goalPagesOf(plan)`. `DocPlan.pages` = 전체 목표 쪽수(초록·목차·참고문헌 포함), 본문 목표 = 장별 목표 합. 온라인 ‘AI 논문’(2026-12-07): 학위논문 60쪽, 장 Ⅰ 서론 6·Ⅱ 이론적 배경 18·Ⅲ 연구 방법 6·Ⅳ 분석 결과 18·Ⅴ 결론 5쪽(본문 제목·연구 설정 목차도 바꿈, 바꾸기 전 원고는 온라인 히스토리 + data/online-doc.AI논문.before-thesis-60p-2026-12-07.json). 장별 초안의 근거 없는 문장은 [보완 필요]. 다운로드 폴더 읽기는 없앰. 드라이브 프로젝트 폴더 = `자료(원본)` + `AI 결과물`(예전 ‘AI 작성글’도 셈, `lib/folders.ts`). 기본 프로젝트(쿠키 없을 때): 온라인 ‘AI 논문’, 내 컴퓨터 ‘한중 수면…’. 사이드바 프로젝트 칸은 sidebar-accent 색(사이드바 안에서는 --foreground 가 밝은색이라 text-foreground 로는 안 보임).
- 원문 PDF 찾기(2026-12-06): 프로젝트 이름과 같은 드라이브 폴더가 없으면(예: 온라인 ‘AI 논문’) 논문작업실의 모든 프로젝트 폴더(`_`·공유 빼고)의 01~06·자료(원본)을 하위 폴더까지 읽음(drive-list·pdf-local). `isAppCard` 는 이제 00_목록만(카드는 휴지통으로 갔고, 저자_연도_제목.pdf 는 진짜 원문). 온라인 자료에 내 컴퓨터에서 바로 연결: `npm run db:link-pdfs -- "AI 논문"`(확인만) / `--apply`(드라이브 앱 DB 로 파일 ID, 같은 논문 PDF 가 둘이면 저자 이름 든 파일).
- 대시보드(2026-12-07 정리): 흐름 줄(자료 수집→자료 분석→AI 집필→출력 + 오른쪽 ‘다음: ○○’ = 할 일 목록의 첫 안 한 것) · 숫자 4개 · 장별 원고 막대(`chapterChars`, 목표 = plan.targets 또는 20쪽÷장 수). ‘지금 할 일’ 목록·‘논문 진행 칸반’은 대시보드에서 뺌(progress-kanban 컴포넌트·app_state ‘progress’ 는 남아 있음). 숨긴 프로젝트: app_state ‘hidden-projects’(id 목록, `lib/hidden-projects.ts`) → 사이드바·기본 프로젝트에서 빠짐, 프로젝트 화면 아래 ‘목록에서 숨기기/보이기’(`project-visibility.tsx`, `setProjectHidden`). 온라인 ‘온라인 시험 프로젝트’ 숨김. 화면 설명은 한 줄(짧게). 숫자 카드 아래 카드 4개(2026-12-07): 한국·중국 자료 비교(학위논문·학술지·보고서·기사, 지역 = 원문 경로/분류의 국내·중국, 없으면 guessRegion) · AI 관련도 분포(1~5등급+평균) · 핵심 선행연구 TOP 5(학술지·학위논문, 관련도→채택→최신, 원문 열기) · 장별 원고 진행. 비면 ‘아직 없음’.
- 숨긴 기능(2026-12-07, 사용자 선택): 탭에서 자료 현황(/sources/stats)·자료 연표(/timeline)·연결 상태(/connections, 사이드바 아래 상태 링크로는 열림)·작동 방법(/guide) 뺌(주소로는 열림) · 프로젝트 화면의 AI 글쓰기 방법 안내·전체 초안 창 삭제(ai-draft-dialog·ai-writing-guide 파일 지움, 서버 writeDraft 는 남음) · 논문 진행 칸반 코드 삭제(progress-kanban·kanban-actions·lib/progress, app_state ‘progress’ 데이터는 그대로) · 서가 ‘칸반 보기’ 토글 뺌(/sources?view=kanban 주소로는 열림) · 공유 창의 ‘드라이브 공유 폴더로 보내기’ 버튼 뺌(sendToDriveShare 서버 함수는 남음). 원문 보기(/viewer)는 남김.
- 드라이브 원문 → 온라인 자료로 추가(2026-12-07, ‘AI 논문’에 170개 추가): `npm run db:import-pdfs -- "AI 논문"`(확인만) / `--apply`(한중 수면 폴더의 01·02·04·05 PDF 중 없는 것 → 새 자료, 파일 이름 "저자_연도_제목"·"연도_저자_제목"·중국어 "제목_저자" → bib, 유형 = 폴더, 본문 = PDF 글자(NUL 제거), bib.pdf 연결, 겹침 = 연결된 파일·KCI 번호·matchPdfs·제목) / `--classify`(AI 판단 없는 자료를 이 컴퓨터 키로 classifySource, 4개씩). 온라인 ‘AI 논문’ 백업: data/online-sources.AI논문.before-delete-2026-12-06.json(92개 지우기 전).

- `lib/store.ts`: JSON 파일 읽기/쓰기, 경로 자동 감지 / `lib/folders.ts`: 폴더 생성 (보호 규칙 구현) / `lib/validate.ts`: 이름 검사 (화면·서버 공용)
- `app/actions.ts`: 서버 함수 (프로젝트 생성, 다시 시도, 폴더 열기, 설정 저장)
- `lib/ai.ts`: Claude API (모델 `claude-haiku-5-5`, 원고 JSON 구조화 출력). 키 순서: 환경 변수 `ANTHROPIC_API_KEY`(버셀) → `data/ai-key.json`(설정 화면에서 저장, gitignore). 키 원문은 브라우저로 보내지 않음(끝 4자리만). AI 초안은 `make_hwpx.py --project`로 저장, 버셀(`VERCEL` 환경 변수)에서는 저장 생략.
- `lib/db.ts`: 슈파베이스 (온라인 전용). `ONLINE` = `VERCEL` 환경 변수 있고 윈도우가 아님 → 프로젝트·AI 초안 기록을 슈파베이스(`projects`, `ai_drafts` 표, `supabase/schema.sql`)에 저장. 내 컴퓨터는 계속 `data/*.json` + 폴더 생성. 비밀 키(`SUPABASE_SERVICE_ROLE_KEY`)는 서버에서만 사용, RLS 켜고 정책 없음(공개 키로 접근 불가).
- `vercel env pull`은 비밀 값을 `[SENSITIVE]`로만 받으므로 로컬에서는 슈파베이스를 쓰지 않는다. 표 변경은 슈파베이스 대시보드 SQL Editor에서 `supabase/schema.sql` 실행.
- 자료 기능(옛 AI WIKI): `lib/sources.ts`(자료·연구 설정 저장: 로컬 `data/sources.json`·`data/research.json`, 온라인 `sources`·`research_settings` 표), `app/source-actions.ts`(자료 저장, AI 분류, 연구 설정), 화면 `/dashboard` `/sources` `/sources/new` `/sources/[id]` `/classify` `/research`. AI 분류는 `lib/ai.ts`의 `classifySource`(Haiku, PARA·관련도 1~5·요약).
- 글쓰기(/write): `components/write-editor.tsx`. 원고 본문은 "# 장 / ## 절 / ### 목" 줄 + 빈 줄 문단, 각주 자리는 `[^id]`(번호는 본문 순서로 자동). 각주에 sourceId 가 있으면 참고문헌에 자동 포함. 규칙·변환은 `lib/bib.ts`(외대 양식: 국문 「논문」『학술지·책』, 국문→중문→영문, 모르는 칸 [보완 필요]). 저장마다 버전 기록(`lib/documents.ts`: 로컬 data/documents.json·document-versions.json·ai-drafts.json, 온라인 documents·document_versions 표). 되돌리기는 예전 내용을 새 버전으로 저장(기록 삭제 없음).
- 논문 집필 흐름(글쓰기 위쪽, `components/writing-flow.tsx` + `lib/writing.ts`): 단계 표시(준비→초록→본문 집필→참고문헌→양식 적용→최종 확인, 저장된 원고 기준 ‘저장✓’, 지금 원고만 되면 ‘저장 전’) · 국문 초록·주제어 칸(`ThesisDoc.abstract`·`keywords`, AI 초안 = `draftAbstractAction` → `lib/ai.ts` `writeAbstract`, 본문만 근거·미리 보고 ‘칸에 넣기’) · 분량(`ThesisDoc.plan` = 학위논문/학술지 논문/연구보고서 + 장 수 + 장별 목표 글자 수, 장마다 쓴 분량/목표/막대) · 편집/미리보기 옆 ‘최종 원고’(A4, 제목→이름＊→초록·주제어→목차→본문·표·각주→참고문헌 쪽) + ‘최종 확인 완료’. 양식 적용·최종 확인은 `ThesisDoc.marks`(formatAt·finalAt, `markDocStage` 가 원고만 저장, 출력 탭에서 PDF·DOCX·HWPX 내보내면 formatAt). 새 칸은 모두 원고 JSON 안이라 온라인(documents.doc)도 그대로. 초록·주제어는 HTML/PDF·DOCX·MD·HWPX(make_hwpx.py front(): 이름 다음·목차 앞) 출력에도 들어감.
- 최종 원고 화면(/final, 사이드바 ‘최종 원고’, 프로젝트별): `components/final-paper.tsx` — 글쓰기에 저장(임시저장 포함)된 원고만으로 A4 흰 종이에 학술 논문 모양(맨 위 한국외국어대학교 · 제목 가운데 · 저자 오른쪽＊ · 국문초록 상자+주제어(없으면 [보완 필요]) · 장 Ⅰ. Ⅱ. / 절 1.1 / 목 1.1.1 · 첫 줄 들여쓰기·양쪽 정렬·명조 계열 · 표 <표 n> · 각주는 위첨자, 장 끝에 모음(＊소속 포함) · 참고문헌 새 쪽, 서지 빠진 문헌은 빨간 ‘서지 정보 보완 필요’ · [보완 필요]/[확인 필요] 노란색). 장 제목 옆 작은 글자 수(분량 목표 있으면 / 목표). ‘PDF로 저장(인쇄)’ = window.print + @media print 로 종이만. 글쓰기 안의 ‘최종 원고’ 보기(writing-flow 의 FinalManuscript)도 그대로 있음. 프로젝트 폴더가 OneDrive 안이라 `.next` 의 폴더가 OneDrive 자리표시(읽기 전용 링크)가 되면 빌드가 EPERM 으로 멈춤 → 그 `.next/static/<폴더>` 를 지우고 다시 build.
- 목차(2026-12-01): 장(#)·절(##)·목(###) 제목 + 참고문헌으로 자동. 자리 = 제목·저자 아래, 국문 초록 위. 켜기/끄기는 최종 원고 화면(‘목차 넣기’)·글쓰기 출력 탭, 기본은 `tocDefault`(분량 설정이 학위논문일 때만). 최종 원고 = 장 Ⅰ.(굵게)/절 1.1(한 칸)/목 1.1.1(두 칸) · HTML/PDF = `.toc` + 인쇄 쪽 번호(@page @bottom-center counter(page)) · 워드 = 진짜 목차 필드(TableOfContents, updateFields — 열 때 쪽 번호 채움, 확인함) + 바닥글 쪽 번호, 참고문헌은 제목1 · HWPX = 양식의 목차 표에 장/절/목/참고문헌(굵게는 안 됨, 쪽 번호는 양식 바닥글), `m.toc` false 면 뺌(파이썬·TS 판 같음 확인). 브라우저 인쇄로는 목차 안 쪽 번호를 계산할 수 없음.
- 서지 정보 보완: `lib/writing.ts` 의 `missingBib`(저자·연도·학술지/출판사) → 참고문헌 탭·자료 상세 서지 칸에 ‘서지 정보 보완 필요’. 서지 칸의 ‘PDF 첫 쪽으로 서지 정보 채우기’ = `suggestBibFromPdf`(내 컴퓨터: bib.originalPdf 첫 2쪽, 아니면 PDF 자료 본문 앞 5,000자 → `extractBib`) → 빈칸만 채우고 금색 테두리, 저장은 사람이.
- **원문 PDF 연결(2026-12-01, 교수님 피드백)**: 파일은 구글 드라이브에만, 앱에는 `Bib.pdf`(`lib/pdf-link.ts` PdfLink = driveId·name·path·linkedAt·how)만. 예전 `bib.originalPdf`(경로만)도 원문 있음으로 침. 화면 `/originals`(사이드바 ‘원문 PDF’, `components/originals-hub.tsx`): 현황 ‘원문 있음 n / 전체 n’(제외 빼고) · ‘원문 연결’(`app/pdf-actions.ts` — 내 컴퓨터 = `lib/pdf-local.ts` scanProjectPdfs 가 G: 의 01~06 폴더 PDF + **드라이브 데스크톱 앱 metadata_sqlite_db 를 임시로 복사해 node:sqlite(process.getBuiltinModule)로 읽어 경로→드라이브 파일 ID**, 온라인 = 브라우저가 Drive API(drive.readonly, 로그인은 /sources/new 로 돌아와 mode "originals" 면 /originals 로 넘김) 로 목록 → `matchPdfs`(규칙 이름 +20·KCI번호·제목·첫 쪽 글자·연도·저자, 확실=8점↑·2등과 4점 차, 헷갈리면 사람이 고름), 앱이 만든 자료 카드(`isAppCard`)는 원문으로 안 침 · 원문 없음 목록 · 학술지·학위논문 받을 목록(`downloadList`: 인용→채택→나머지, KCI·RISS·원래 주소, 저장할 이름 복사, 엑셀 GET /api/originals/list, 내 컴퓨터는 08_출력물 에 저장) · 다운로드 폴더 가져오기(내 컴퓨터, 이름+첫 2쪽 글자로 짝 → `pdfFolder`/`pdfFileName` 으로 옮기고 이름 바꿔 연결, _2). 자료 상세 `components/pdf-viewer.tsx`: drive.google.com/file/d/<id>/preview iframe + 새 창, 드라이브 ID 없으면 내 컴퓨터는 `/api/sources/pdf/[id]`(G: 파일). 자료 관리·대시보드에 원문 있음/전체. `npm run db:push -- --apply` 가 빈 bib 칸(자료 유형·pdf)을 온라인에 채움. 스크립트: `drive:reorganize -- --apply --web-pdfs [--limit 20 --delay 6]`(기사·웹자료·보고서 공개 페이지 → 크롬 headless PDF 인쇄, 공개 PDF 주소면 그대로 받음, 엣지는 바로 끝나서 파일 생길 때까지 기다림, 실패는 08_출력물/웹PDF_실패목록_날짜.xlsx, 백업 sources.before-web-pdf.json) · `--archive-cards`(원문 연결된 자료의 카드 PDF → `_정리 전 보관/자료카드_pdf/<프로젝트>/<폴더>`). pdf-local 의 fs 호출에는 `/*turbopackIgnore: true*/`(안 붙이면 온라인 번들이 프로젝트 전체를 싣는 경고).
- 원문 PDF 화면(/originals·/originals/list)은 고른 프로젝트 자료만 셈(2026-12-07, 예전엔 계정 전체 448 = AI 논문 255 + 프로젝트 없는 자료 193). 받을 목록·엑셀(downloadRows/downloadXlsx 의 projectId)과 자동 연결(runMatch)도 그 프로젝트 자료에만.
- 원문 PDF 이름 규칙: `연도_저자_제목.pdf`(예전 `<카드>_원문.pdf` 도 알아봄). `--lists` 가 찾은 원문을 이 이름으로 바꿈(같은 폴더, _2, 처음부터 있던 PDF_OF 는 그대로).
- 소비자 후기 분석(/reviews, 사이드바 ‘소비자 후기 분석’, 기본 프로젝트 ‘한중 수면 건강식품 웰니스 연구’): 수집양식 `lib/review-template.ts`(번호·국가·플랫폼·제품명·제품 유형(성분)·게시일·별점·구매인증·후기 원문·수집일, 작성자 아이디·닉네임 칸 없음, 드롭다운) — 앱 ‘수집양식 내려받기’(GET /api/reviews) · 드라이브 `npm run reviews:template`(09_분석자료/소비자후기_수집양식.xlsx, 있으면 _2). 올리기 POST /api/reviews → `lib/reviews.ts` parseReviewSheet(머리글 이름으로, 같은 후기 = 국가·플랫폼·원문 sha1 건너뜀) → app_state ‘reviews:<프로젝트 id>’(로컬·온라인 둘 다). AI 분류 `classifyReviewsAction`(4개씩) → `lib/ai.ts` `classifyReview`(①구매 동기 ②선택 기준 ③정보 탐색·신뢰 ④이용 경험·평가(만족/불만족/혼합) + 웰니스 6영역 + 중국어 번역 + 광고 의심) → `verifyCoding` 이 근거 문장이 원문에 그대로 없으면 그 분류를 버림. 연구자 확인 창에서 고치고 ‘확정’(근거가 원문에 없으면 확정 못 함), 광고로 판단하면 집계 제외. 집계(`lib/review-types.ts` summarize)는 확정만 · 국가별 영역 건수·비율·대표 인용문. ‘글쓰기 Ⅳ장에 표 넣기’ = `insertReviewTableAction` → 넷째 ‘# 장’ 끝에 마크다운 표(<표> 제목 줄)+주석 문단, 장이 4개보다 적으면 맨 끝에 ‘분석 결과’ 장, 버전 저장. 후기 자동 수집(크롤링)은 하지 않음.
- 장별 AI 초안(글쓰기 → AI 초안 탭, `components/chapter-drafter.tsx`): 연구 설정 목차(`chapterOutline`, 비면 researchBasis)에서 장을 골라 `draftChapterAction` → `lib/chapter-draft.ts`(채택=decision.status adopted 자료만, 그 장 토픽 자료 우선, 최대 24개·앞 1,500자) → `lib/ai.ts` `writeChapter`(Haiku, 구조화 출력: 절 2~3개·문장마다 근거 S번호, 근거 부족이면 enough=false). 문장마다 근거 자료를 [^id] 각주(sourceId 포함 → 참고문헌 자동), 근거 없이 숫자 있는 문장은 [확인 필요]. 미리보기 후 ‘본문에 넣기’ = mergeChapter(같은 장이면 그 장 끝에, 없으면 목차 순서 자리) + saveDocument(히스토리). 한 장 약 $0.006(≈9원)·30초.
- 자료 서지 정보: `Source.bib`(kind·authors·year·journal·volume·issue·pages·publisher·place·doi·kciId·category). 자료 상세의 `components/bib-form.tsx`에서 편집.
- 내 컴퓨터 원고 → 온라인: `npm run db:push-doc -- "프로젝트 이름"`(확인만) / `--apply`(보내기). `scripts/push-doc.mjs` — 마지막 pull(‘온라인 원고 가져옴’ 버전) 뒤 온라인 원고가 바뀌었으면 멈춤(`--force` 로만), 보내기 전 온라인 원고를 온라인 히스토리에 남김, research 보존, 각주 자료가 온라인에 없으면 멈춤, 각주 자료의 ‘채택’·빈 서지 칸(자료 유형 등)을 온라인 자료에 맞춤(이미 있는 값은 그대로).
- 학위논문 참고문헌: `Bib.materialType === "학위논문"` 이면 `저자(연도), 「제목」, ○○대학교 대학원 ○○학위논문` (대학원 = bib.publisher, 학위 구분 = bib.journal 칸, 서지 칸 화면에서도 이 이름으로 보임). 비면 [보완 필요], missingBib 은 ‘대학원·학위 구분’.
- 2.5절 선행연구(2026-12-01): ‘AI 논문’ 원고 2.5절을 앱 자료 11편의 **초록에 있는 내용만**으로 다시 씀(갈래 4개 ###, 자료 각주 → 참고문헌 자동), 그 11편은 채택으로(백업 data/sources.before-2-5.json).
- 온라인 원고 → 내 컴퓨터: `npm run db:pull-doc -- "프로젝트 이름"`(확인만) / `--apply`(가져오기). `scripts/pull-doc.mjs` 가 주인 계정의 온라인 원고·각주 자료를 data/*.json 에 넣음(같은 이름 로컬 프로젝트에, 없으면 기록만 새로; 기존 원고는 히스토리에 남김). HWPX 는 장 1개부터 내보낼 수 있음.
- 드라이브 폴더 구조로 내보내기(내 컴퓨터 전용): `npm run drive:export`(확인만) / `-- --apply`. `scripts/export-drive.mjs` 가 채택 자료를 자료 1개=.md 1개로 <내 드라이브>/논문작업실/<프로젝트>/01_KCI·02_중국·03_기사·04_유튜브·05_원고·06_출력물 에 쓰고 폴더마다 00_목록.md. 새 파일만(wx·COPYFILE_EXCL), 같은 이름은 건너뜀, 옵시디언 안 건드림.
- 자료 유형(`lib/material-type.ts`): `Bib.materialType` = 학위논문·학술지논문·단행본·보고서·통계·신문기사·웹자료·영상자료 (빈칸 = 확인 필요). 비어 있으면 `guessMaterial`(주소·제목·본문 앞)로 짐작 — 대시보드 ‘유형별 자료 수’ 카드, 자료 상세 서지 칸의 유형 버튼. 새 자료는 `addSources` 가 짐작해 저장, 드라이브 폴더 가져오기는 폴더 이름(`materialFromFolder`, 예: 02_학술지논문 / 국내)으로 저장.
- 드라이브 유형별 정리(내 컴퓨터 전용, 2026-11-24 실행함): `npm run drive:reorganize`(확인만) / `-- --apply` / `-- --sample <폴더>`(견본만). `scripts/reorganize-drive.mjs` 가 <내 드라이브>/논문작업실/<프로젝트>/ 에 01_학위논문(국내·중국)·02_학술지논문(국내·중국)·03_단행본·04_보고서·통계·05_신문기사·웹자료·06_영상자료·07_원고·08_출력물·99_분류확인필요 + 자료마다 "저자_연도_제목.docx" + 폴더마다 00_목록.xlsx(jszip 으로 직접 만듦). 예전 01_선행연구~06_출력물·시연/연습/테스트 프로젝트 폴더는 `논문작업실/_정리 전 보관/` 으로 옮기기만. 사람이 정한 예외는 스크립트의 OVERRIDE·META. 앱 기록 백업 data/sources.before-material-type.json. (예전 `drive:export` 는 옛 01~06 구조용)
- 자료 카드 PDF·원문 PDF(2026-11-24): 카드 .docx 는 Word 로 같은 이름 .pdf 로 바꾸고 .docx 는 `_정리 전 보관/자료카드_docx/<같은 경로>` 로 옮김(스크립트는 .pdf 가 있으면 카드 이름으로 .pdf 를 씀). `npm run drive:reorganize -- --apply --lists [--download-list]` = 00_목록.xlsx 다시(예전 목록은 `_정리 전 보관/예전 00_목록 (날짜)`), ‘원문 PDF’ 칸, 같은 폴더의 원문 PDF 를 찾아 `bib.originalPdf`(논문작업실 기준 경로, 백업 sources.before-original-pdf.json)에 저장, `--download-list` 면 프로젝트 맨 위에 원문_다운로드_목록.xlsx(채택 또는 관련도 4~5 의 국내 학술지논문·학위논문, KCI 상세 주소). 원문 찾기 순서: PDF_OF → "<카드 이름>_원문.pdf" → 파일 이름의 KCI 번호 → 제목 앞 14자(하나만 맞을 때). 자료 상세 출처 카드의 ‘원문 PDF 열기’(`openOriginalPdf`, 내 컴퓨터 전용). 서지 칸 저장은 originalPdf 를 바꾸지 않음. 사이트에서 PDF 자동 대량 다운로드는 하지 않음.
- **자료 카드 폐지(2026-12-06, 교수님 피드백)**: 드라이브에는 실제 원문 PDF 만. 카드 579개(01~06 의 "저자_연도_제목.pdf" + `_정리 전 보관/자료카드_pdf`·`자료카드_docx`)를 `npm run drive:reorganize -- --trash-cards`(확인만) / `-- --apply --trash-cards` 로 드라이브 휴지통에 보냄(앱에 연결된 원문·카드 모양이지만 헷갈리는 파일은 지우지 않고 목록만). 이제 `--apply` 는 카드를 만들지 않음(`--with-cards` 일 때만). `drive:export` 는 은퇴(`--old-cards` 일 때만 돎). 00_목록.xlsx 칸 = 번호·저자·연도·제목·출처·내 결정·원문(있음/없음)·원문 PDF.
- HWPX 내보내기: `app/api/hwpx/export` → `lib/hwpx.ts` → 내 컴퓨터 = `make_hwpx.py --out --template [--line-spacing 160]`(검사 포함), **온라인 = `lib/hwpx-js.ts`**(make_hwpx.py 를 그대로 옮긴 TypeScript 판, @xmldom/xmldom + jszip, 기본 외대 양식만 — 버셀에는 파이썬이 없어서). 두 판의 본문 XML 이 바이트까지 같음을 확인함(2026-12-01) → make_hwpx.py 를 고치면 hwpx-js.ts 도 같이 고칠 것. 양식 파일은 next.config `outputFileTracingIncludes` 로 함수에 같이 올림. 줄 간격 고르기: 외대 학위논문 그대로(180%) / 학술지(160%, 본문 문단 paraPr 만 바꿈) — 출력 탭·최종 원고 화면. 양식 업로드(`app/api/hwpx/templates`)는 `--check-template`로 검사 후 data/templates/ 에 저장(내 컴퓨터 전용). 외대 양식 구조(스타일 번호 35·37·38·39·43~45·49·50)가 있어야 함. 각주 안 대괄호는 한 겹·짝 맞으면 그대로, 아니면 전각 괄호(bib.ts docToManuscript).
- KCI(/kci, `lib/kci.ts`): 키 없으면 KCI 검색 결과를 새 탭(POST 양식)으로 열고, 논문 주소(ART번호)를 붙이면 상세 페이지의 숨은 칸(hdnAuthor 등)에서 서지를 읽음. 키가 있으면 Open API(openApiSearch.kci, 신청 IP에서만 → 내 컴퓨터 전용). KCI OAI-PMH는 이 IP를 방화벽에서 차단해 쓰지 않음. 키는 data/kci-key.json 또는 KCI_API_KEY.
- AI 판단 + 연구자 확정: `sources.classification`(jsonb)에 AI 판단(relevance 1~5, topic, keywords, reason, confidence, para, summary)과 연구자 확정(`decision`: status 채택/보류/제외, finalTopic, finalKeywords, note)·기록(`log`)을 함께 저장. relevance 0 = AI 미판단. 판단 기준은 `lib/research.ts`의 `researchBasis`(프로젝트 연구 설정, 비면 공통 연구 설정). AI는 제목+앞 2,000자만(Haiku, effort low). 화면: 자료 관리의 `sources-list`·`bulk-classify`(4개씩 병렬, 진행률)·`source-review-dialog`.
- 프로젝트별 연구 설정(/research): 로컬 data/project-research.json, 온라인은 `documents.doc.research`(새 표 없이; dbSaveDoc 는 research 를 보존). 저장마다 바뀐 칸 이력.
- 슈파베이스 비밀 키로는 표·칸을 만들 수 없다(데이터만). 새 정보는 가능하면 기존 jsonb 칸에 넣는다.
- 자료 수집(/sources/new, `components/source-intake.tsx`): 탭 = 직접 입력·KCI 검색·옵시디언 가져오기(내 컴퓨터만, Clippings 새 노트만)·파일 올리기(`/api/sources/upload`: pdf=unpdf, docx=mammoth, txt·md)·목록 가져오기(`/api/sources/list`: xlsx=read-excel-file, csv 직접 파싱, 머리글 한/영). 저장은 `lib/source-intake.ts`의 `addSources`(id·제목·주소 중복 건너뜀). "들어오면 바로 AI 판단"은 `components/auto-classify.tsx`.
- 자료 연표(/timeline): `bib.year` 기준. 옵시디언 스크랩의 published·author 머리말로 빈 서지 칸을 채움(import-obsidian.mjs, db:push 도 온라인 빈 칸만 채움).
- 연결 상태(/connections + 사이드바 아래): `lib/connections.ts` 의 `checkFour`(옵시디언·드라이브·KCI·AI 실제 확인, 사이드바는 5분 기억) + 슈파베이스. 초록=연결됨, 회색=연결 안 됨+이유. 온라인의 옵시디언·KCI는 "내 컴퓨터에서 연결됨 · 마지막 가져오기"(자료의 고정 id·bib.kciId 날짜), 온라인 드라이브는 브라우저의 구글 로그인 토큰(`components/google-status.tsx`, sessionStorage 1시간)으로 초록. 작동 방법(/guide): Mermaid 흐름도 + 단계 카드.
- 구글 드라이브(온라인): `components/drive-picker.tsx` — 팝업(GIS)은 크롬 COOP 때문에 바로 닫혀서 **화면 이동(리다이렉트, response_type=token)** 방식. 돌아오는 주소 `/sources/new`(구글 클라우드 승인된 리디렉션 URI에 등록), state·프로젝트는 sessionStorage, 돌아오면 #access_token 을 지우고 바로 Picker. 범위 **drive.readonly**(폴더 통째로 가져오기에 필요, 테스트 사용자만; 탭에 받은 권한을 gdrive_scope 로 기억). 폴더 통째로 가져오기: 우리 폴더 창 `components/drive-folder-browser.tsx`(구글 Picker 는 드라이브 전체 폴더를 평평하게 보여 줘서 안 씀 — Drive API 로 ‘논문작업실’부터 한 단계씩, 파일은 흐리게) → Drive files.list(00_목록 있는 폴더의 자료 카드 "저자_연도_제목.pdf/docx"·00_목록·`_정리 전 보관`·07_원고·08_출력물·AI 작성글 은 건너뜀, "…_원문.pdf" 는 가져옴) 로 하위 폴더까지(최대 500) → ensureProjectNamed(메인 폴더 이름 프로젝트, 없으면 만듦) → existingDriveOrigins(이미 있는 주소 건너뜀) → 파일 하나씩 /api/sources/upload(categories = 하위 폴더 경로 → bib.category), 진행률. 대시보드 드라이브 폴더별 카드. next.config 에 COOP same-origin-allow-popups. 환경 변수 값은 `lib/google.ts` 가 앞뒤 공백·따옴표를 뗌. 그다음 Picker → 브라우저가 파일을 받아 `/api/sources/upload`(origins 칸)로 보냄. 환경 변수 NEXT_PUBLIC_GOOGLE_CLIENT_ID·API_KEY·APP_ID(`lib/google.ts`). 내 컴퓨터는 데스크톱 앱 폴더를 읽기만(`listDriveFolder`·`readDriveFiles`). 한글 글자 추출은 `lib/hangul.ts`(hwpx=zip XML, hwp=cfb+PARA_TEXT, cfb 는 type "array"로 읽어야 함).
- 링크 가져오기: `lib/link-import.ts`(유튜브 페이지의 제목·채널·날짜·자막, 막히면 설명 + [보완 필요]; 유튜브 내부 API 우회는 쓰지 않음; 남의 영상 자막을 받는 공식 방법은 없음). 대신 자료 상세의 `components/transcript-card.tsx`(유튜브 자료만, 자막 없으면 금색으로 눈에 띔)에 스크립트를 붙여넣으면 `saveTranscript`가 시간 표시를 지우고 "## 자막 (직접 붙여넣음)"으로 저장한 뒤 AI 판단을 다시 함. 목록 중복: DOI·KCI ID·제목+연도.
- 출력(글쓰기 → 출력 탭): `components/doc-export.tsx` + `lib/export-doc.ts`(PDF=인쇄 창, DOCX=docx 라이브러리로 브라우저에서, HTML·MD), HWPX 만 내 컴퓨터. 표: 원고의 마크다운 표(`| 칸 | 칸 |`, 바로 위 줄 `<표 1> 제목`이면 표 제목)를 `lib/table.ts` 의 `parseTable` 이 읽어 미리보기·HTML/PDF·DOCX(테두리 표)·MD·HWPX(make_hwpx.py 의 외대 양식 표, 칸 안 각주는 빠짐)에 표로 넣고 <표 N> 번호를 매김. 확인할 곳 = [보완 필요] + 출처 없는 각주. 임시저장(`tempSaveDocument`→`saveDocOnly`, 버전 없음) / 저장(버전 기록).
- 디자인: 다른 학생 앱의 배치를 따라 하지 않는다 (우리만의 베이지 디자인과 배치).
- 사이드바의 현재 메뉴 표시(`usePathname`)는 `<Suspense>` 안에 있어야 한다 (`/sources/[id]`처럼 주소를 미리 모르는 화면 때문에 빌드 실패).
- 로그인(온라인 전용, 여러 사람이 각자 계정): `proxy.ts`(로그인 안 하면 `/welcome`만), `lib/auth.ts`(`currentUser`·`requireUserId`, 슈파베이스 Auth + `@supabase/ssr` 쿠키), `app/auth-actions.ts`(이메일 링크·구글·로그아웃), `app/auth/callback`(로그인 확정 → `dbPrepareAccount`: 주인은 user_id 없는 자료 넘겨받기, 처음이면 '새 프로젝트 1'). 내 컴퓨터(`ONLINE`=false)도 시연용으로 **로그인 화면부터**: 주인 계정(OWNER_EMAIL) 이메일+비밀번호를 슈파베이스로 확인만 하고(`localPasswordLogin`, .env.local 의 SUPABASE_SECRET_KEY) 서명 쿠키 `local_session`(`lib/local-session.ts`, 이메일 base64url·7일)을 둔다. proxy 의 `localGate`가 쿠키 없으면 /welcome, /admin-password 는 로그인 없이 열림. 자료 저장·KCI·옵시디언·HWPX 는 그대로 내 컴퓨터(`currentUser()`는 계속 null).
- 비밀번호 재설정(온라인): 로그인 화면 ‘비밀번호를 잊으셨나요?’ → `sendPasswordReset`(redirectTo = /auth/callback?next=/reset-password) → 콜백이 로그인 확정 후 `/reset-password`(새 비밀번호 두 번, `setMyPassword`). 슈파베이스 URL Configuration의 Redirect URLs 에 `https://thesis-app-self-alpha.vercel.app/**` 가 있어야 함. 링크는 요청한 같은 브라우저에서 열어야 함(PKCE).
- 관리자 비밀번호 바꾸기(내 컴퓨터 전용, /admin-password): 메일 없이 `.env.local` 의 SUPABASE_SECRET_KEY 로 OWNER_EMAIL 계정 비밀번호를 바꿈(`app/admin-actions.ts`). 문지기 `lib/local-admin.ts` 의 `isLocalAdmin`(ONLINE·VERCEL_ENV 면 false, Host 가 localhost·127.0.0.1 일 때만) — 화면은 notFound, 서버 함수도 거절.
- 계정마다 자료 따로: `lib/db.ts` 의 모든 함수가 `user_id` 로 거른다(비밀 키는 RLS를 건너뛰므로). 표·RLS는 `supabase/auth.sql`(SQL Editor에서 Run). 공통 연구 설정·사용자 AI 키는 `user_settings` 표.
- AI 키(온라인): 버셀 `ANTHROPIC_API_KEY` 는 주인(`OWNER_EMAIL` 환경 변수)만. 다른 사람은 설정에서 자기 키(user_settings.ai_key), 없으면 `lib/rule-classify.ts` 규칙 기반 분류.
- 작은 저장소 app_state(`lib/app-state.ts`, 온라인 표는 `supabase/app-state.sql` 을 SQL Editor에서 Run, 로컬 data/app-state.json): 키→JSON, 사람마다 따로.
- 공유(`lib/shares.ts`, `app/share-actions.ts`, `components/share-button.tsx`): 자료·프로젝트를 ‘공유해도 되는 자료’로 표시하면 app_state 의 share:<토큰> → /share/<토큰>(로그인 없이, 제목·출처·서지·AI 요약만; 본문·메모 없음). 공유 끄기 = 키 삭제. 드라이브 공유 폴더로 보내기(내 컴퓨터 전용): <내 드라이브>/논문작업실/공유/<이름>.md (새 파일만, _2 붙임).
- **속도(2026-12-07)**: `getSources()` 는 이제 목록만(본문 content = "", 온라인 `LIST_COLS` 로 content 칸을 안 읽음 — 예전엔 화면마다 PDF 글자 5.5MB). 본문이 필요하면 `getSource(id)`(하나, 본문 포함) · `getSourceContents(ids)`(장별 AI 초안이 고른 자료만). 저장 보호: `saveSource`/`dbSaveSource` 는 content 가 비어 오면 본문을 바꾸지 않음. 서가는 처음 100줄만 그리고 ‘더 보기’(거르기 바뀌면 다시 100줄), 검색은 본문 앞부분 대신 제목·출처·AI 요약·토픽·키워드.
- 서가 채택·보류·제외(2026-12-07 고침): 예전엔 누를 때마다 자료 본문(PDF 글자) 전체를 읽고 다시 쓰고 revalidatePath 로 서가 전체(온라인 약 5.5MB)를 다시 읽어서 한 번에 몇 초 → 여러 번 누르면 줄 서서 기다리다 새로고침하면 사라짐. 이제 `updateClassifications`(lib/sources.ts, 온라인 `dbGetClassifications`·`dbSetClassifications` = classification·updated_at 칸만)로 판단만 저장하고 화면은 다시 그리지 않음(decideSource·decideSources). 서가는 누르면 바로 색이 바뀌고(낙관적), 실패하면 되돌리고 ‘저장 실패’ 알림, 저장 중엔 창 닫기 경고. 묶음 저장(누른 것을 모아 마지막 누름 0.7초 뒤 `decideBatch` 한 번, 보내는 중 누른 것은 다음 묶음, 온라인 업데이트 25개씩 동시) · 왼쪽 체크로 여러 개 한꺼번에 채택·보류·제외·미정, ‘관련도 4등급 이상 학술지·학위논문 모두 채택’(지금 범위의 미정만, 확인창에 개수, 보류·제외는 그대로).
- 칸반: `components/kanban-board.tsx`(공용, 끌어 옮기기). 자료 관리 /sources?view=kanban(`sources-kanban.tsx`, decideSource 로 미정·채택·보류·제외). 대시보드 논문 진행 칸반(`progress-kanban.tsx`, `lib/progress.ts` app_state ‘progress’, 자료 모으기→초안→수정→출력; 저장 없으면 원고 있으면 초안).
- 첫 화면(/welcome): `welcome-slides.tsx` 슬라이드 5장(4.5초 자동, 점 버튼) + 작은 로그인 칸 + 오른쪽 위 `google-login-button.tsx`(온라인·구글 켜져 있을 때만, 둘러보기 중 앱 화면 머리에도). 로그인 때는 이메일·프로필만, 드라이브 권한은 드라이브 버튼에서 따로.
- 푸터 `site-footer.tsx`(루트 레이아웃, 이메일 없음) + /privacy · /terms(`legal-page.tsx`). proxy 에서 /share·/privacy·/terms 는 로그인 없이 열림.
- 색: 크림(ivory) 바탕 · 선명한 주황(--orange = primary) · 따뜻한 골드(--gold) · 짙은 웜 브라운 글씨. 다른 브랜드 이름·로고는 쓰지 않는다.
- Next.js 16.4.6 (16.4.2 는 보안 취약점으로 빌드가 막힘).
- 화면 구조: 사이드바 있는 화면은 `app/(main)/` (주소는 그대로), `/welcome` 은 사이드바 없음. 사이드바 아래 `components/sidebar-account.tsx`(이메일·연결 상태·로그아웃).
- 이 Next.js는 `cacheComponents`가 켜져 있다: `export const dynamic` 사용 불가. 파일을 읽는 화면은 `<Suspense>` 안의 컴포넌트에서 `await connection()` 후 읽는다.

## AI 논문 초안 (hufs-thesis-hwpx 스킬)

- "OO 프로젝트로 OO 주제 논문 초안 써줘" → 원고 JSON 작성 → `make_hwpx.py --project` → `<내 드라이브>\논문작업실\<프로젝트>\AI 작성글\YYYY-MM-DD_제목.hwpx`
- Python 3.12: `%LOCALAPPDATA%\Programs\Python\Python312\python.exe` (`python`이 Windows 스토어 안내로 연결되면 이 경로 사용), 라이브러리 python-hwpx 6.8.0
- 서식 기준은 사용자가 준 양식 `논문양식.hwpx` → 스킬의 `assets/template.hwpx`(사본). 스크립트는 양식의 header.xml·쪽 설정을 그대로 쓰고 양식 문단을 복제해 내용만 바꾼다.
- 양식 구성: 제목 → 이름(＊각주) → 목차(표) → 본문 1. / 1.1. / 1.1.1 → 각주 → 예문 (1) a. b. → <표 N> → 참고문헌(『책』「논문」). 초록·표지 없음.
- 기존 hwpx는 절대 덮어쓰지 않음(`_2` 붙임).
- 없는 문헌·결과를 지어내지 않는다: `[확인 필요]`, `[예시 결과]` 자리 표시 사용.

## 실행 방법

- 개발 서버: `npm run dev` → http://localhost:3000
- 시연(빠른 실행): `npm run build` 후 `npm run start` → http://localhost:3000 (코드를 고치면 다시 build)
- 공용 UI: 툴팁 `components/hint.tsx`, 알림 `sonner`의 `toast`, 제목 `components/page-header.tsx`, 로딩 `components/page-skeletons.tsx`

## 깃허브 자동 커밋·푸시

- 저장소: https://github.com/hhyeem33-hub/thesis-app (공개), 기본 브랜치 `main`.
- **규칙: 코드를 고치는 작업을 마칠 때마다 커밋하고 푸시한다.** 커밋 메시지는 무엇을 바꿨는지 쉬운 한국어로 쓴다.
- **푸시는 한 작업에 한 번만, 마지막에 모아서.** 작업 중에는 커밋만 하고, 끝날 때 `git push` 한 번으로 모든 커밋을 같이 보낸다. 푸시를 짧은 간격으로 여러 번 하면 버셀이 배포를 여러 개 만들고, 예전 커밋의 배포가 늦게 끝나 라이브(production)를 덮어쓸 수 있다 (2026-11-09에 실제로 생김 → `vercel promote <최신 배포 주소>`로 되돌림).
- 푸시 뒤에는 `vercel ls`로 라이브 배포가 마지막 커밋인지 확인한다.
- 자동화: `.claude/settings.json`의 Stop 훅이 `.claude/hooks/auto-commit.sh`를 실행해, 응답이 끝날 때 남은 변경을 자동으로 커밋·푸시한다 (방금 다른 푸시가 있었으면 한 번에 모아 보내도록, 직접 푸시는 하지 않고 훅에 맡겨도 된다).
- 올리면 안 되는 것은 `.gitignore`로 막는다: `node_modules`, `.next`, `*.zip`, `data/*.json`(내 컴퓨터 경로), `연구계획서.txt.txt`(개인 자료), `.env*`·키 파일 등 비밀 정보. 새 비밀 정보나 개인 자료 파일이 생기면 커밋 전에 `.gitignore`에 먼저 추가한다.
