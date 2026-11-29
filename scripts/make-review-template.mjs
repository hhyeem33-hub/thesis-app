// 드라이브 '논문작업실/<프로젝트>/09_분석자료/소비자후기_수집양식.xlsx' 만들기 (내 컴퓨터 전용)
//   npm run reviews:template                       → 기본 프로젝트 '한중 수면 건강식품 웰니스 연구'
//   npm run reviews:template -- --project "이름"
// 이미 같은 이름의 파일이 있으면 덮어쓰지 않고 '_2' 를 붙여 새로 만든다. 다른 파일은 건드리지 않는다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const { makeReviewTemplate } = await import(pathToFileURL(path.join(ROOT, "lib", "review-template.ts")).href);

const i = process.argv.indexOf("--project");
const PROJECT = i > 0 && process.argv[i + 1] ? process.argv[i + 1] : "한중 수면 건강식품 웰니스 연구";
const settingsFile = path.join(ROOT, "data", "settings.json");
const driveRoot = existsSync(settingsFile) ? JSON.parse(readFileSync(settingsFile, "utf8")).driveRootPath : "";
if (!driveRoot || !existsSync(driveRoot)) {
  console.error("구글 드라이브 폴더를 찾지 못했어요. 앱 설정의 ‘내 드라이브 경로’를 확인해 주세요.");
  process.exit(1);
}
const base = path.join(driveRoot, "논문작업실", PROJECT);
if (!existsSync(base)) {
  console.error(`프로젝트 폴더가 없어요: ${base}`);
  process.exit(1);
}
const dir = path.join(base, "09_분석자료");
mkdirSync(dir, { recursive: true });
let name = "소비자후기_수집양식.xlsx";
for (let n = 2; existsSync(path.join(dir, name)); n++) name = `소비자후기_수집양식_${n}.xlsx`;
writeFileSync(path.join(dir, name), await makeReviewTemplate(), { flag: "wx" });
console.log(`만들었어요: ${path.join(dir, name)}`);
