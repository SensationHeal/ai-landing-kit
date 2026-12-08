#!/usr/bin/env bash
# privacy_scan.sh — 提交 / 发布前的隐私扫描（Privacy scan before commit or publish）
#
# 用法 Usage:
#   bash tools/privacy_scan.sh            # 扫描整个仓库（scan the whole repo）
#   bash tools/privacy_scan.sh --staged   # 只扫暂存区（scan staged files; used by the pre-commit hook）
#
# 私有词表 Private wordlist:
#   人名、机构名等敏感词放在仓库「外面」的一个文本文件里，一行一个，绝不提交进仓库。
#   Sensitive names live in a text file OUTSIDE the repo (one per line) and are never committed.
#   路径由环境变量 PRIVACY_WORDLIST 指定；没设时找仓库上一级的「隐私词表-只在本机.txt」。
#
# 命中任何一条就以非 0 退出（exit non-zero on any hit）。

set -u
ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT" || exit 2

WORDLIST="${PRIVACY_WORDLIST:-$ROOT/../隐私词表-只在本机.txt}"

if [ "${1:-}" = "--staged" ]; then
  FILES=$(git diff --cached --name-only --diff-filter=ACM)
else
  FILES=$(git ls-files; git ls-files --others --exclude-standard)
fi
# 扫描器自己和许可证文件不扫（skip the scanner itself）
FILES=$(printf '%s\n' "$FILES" | grep -v -e '^tools/privacy_scan.sh$' -e '^$' | sort -u)
[ -z "$FILES" ] && { echo "privacy_scan: 没有要扫的文件 / nothing to scan"; exit 0; }

HIT=0
report() { echo "✗ [$1] $2"; HIT=1; }

# 1) 通用模式（generic patterns）
PATTERNS=(
  '/Users/[A-Za-z0-9._-]+'                 # macOS 用户目录 / home paths
  '/home/[A-Za-z0-9._-]+'
  'C:\\Users\\'
  '1[3-9][0-9]{9}'                         # 中国大陆手机号 / CN mobile numbers
  'sk-[A-Za-z0-9_-]{16,}'                  # API keys (OpenAI/Anthropic style)
  'sk-ant-[A-Za-z0-9_-]{10,}'
  'AKID[A-Za-z0-9]{10,}'                   # 腾讯云 SecretId
  'AKIA[0-9A-Z]{16}'                       # AWS
  'ghp_[A-Za-z0-9]{20,}'                   # GitHub token
  'xox[baprs]-[A-Za-z0-9-]{10,}'           # Slack token
  '([0-9]{1,3}\.){3}[0-9]{1,3}'            # IPv4 地址（127.0.0.1 也会报，人工放行）
  '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'   # email
  'BEGIN [A-Z ]*PRIVATE KEY'
)
while IFS= read -r f; do
  [ -f "$f" ] || continue
  for p in "${PATTERNS[@]}"; do
    out=$(grep -nIE -- "$p" "$f" 2>/dev/null | grep -v 'privacy-scan:allow' | head -3)
    [ -n "$out" ] && report "$p" "$f: $(echo "$out" | head -1 | cut -c1-120)"
  done
done <<< "$FILES"

# 2) 私有词表（private wordlist）
# 署名类文件（LICENSE 等）本来就要写作者名，列在 tools/privacy_allow_files.txt 里的文件跳过词表、照扫通用模式。
ALLOW_FILES="$ROOT/tools/privacy_allow_files.txt"
if [ -f "$WORDLIST" ]; then
  while IFS= read -r f; do
    [ -f "$f" ] || continue
    if [ -f "$ALLOW_FILES" ] && grep -qxF -- "$f" "$ALLOW_FILES"; then continue; fi
    out=$(grep -nIF -f "$WORDLIST" "$f" 2>/dev/null | grep -v 'privacy-scan:allow' | head -3)
    # 不把命中的词打印出来，只报行号（do not echo the private word itself）
    [ -n "$out" ] && report "wordlist" "$f: 行/line $(echo "$out" | cut -d: -f1 | tr '\n' ' ')"
  done <<< "$FILES"
else
  echo "⚠ 没找到私有词表 / private wordlist not found: $WORDLIST （只跑了通用模式）"
fi

if [ $HIT -ne 0 ]; then
  echo "privacy_scan: 有命中，先处理再提交 / hits found, fix before committing."
  echo "确属误报的行，可在行尾加注释 privacy-scan:allow 并在 CHANGELOG 说明。"
  exit 1
fi
echo "privacy_scan: ✓ 干净 / clean ($(printf '%s\n' "$FILES" | wc -l | tr -d ' ') files)"
