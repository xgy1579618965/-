export interface KbFormRow {
  label: string
  unit: string
  numeric: boolean
}

/** 为新点 HTML 表单注入 InitPage / 开标一览表行数据，使其可脱离 form.js 独立渲染 */
export function prepareEpointHtmlForm(
  html: string,
  kbRows: KbFormRow[],
  projectNo: string,
  projectName: string,
): string {
  let s = html.replace(/^\uFEFF/, '')
  s = s.replace(/<link[^>]+form\.css[^>]*>/gi, '')
  s = s.replace(/<script[^>]+src=[^>]+>\s*<\/script>/gi, '')
  s = s.replace(/font-size:\s*14\.0pt\s+line-height/g, 'font-size: 14.0pt; line-height')

  s = s.replace(/<script type="text\/javascript">\s*InitPage\(\);[\s\S]*?<\/script>/gi, '')

  const rowsScript = kbRows
    .map((r, i) =>
      `InsertRow(${JSON.stringify(r.label)}, ${i + 1}, ${JSON.stringify(r.unit)}, ${r.numeric ? 'true' : 'false'});`,
    )
    .join('\n  ')

  const inject = `<script type="text/javascript">
function TextKeyDownForNum() {}
function BeforePrint() {}
function InitPage() {
  var no = document.getElementById('sys_ProjectNo');
  if (no) no.value = ${JSON.stringify(projectNo)};
  var nm = document.getElementById('sys_ProjectName');
  if (nm) nm.value = ${JSON.stringify(projectName)};
  ${rowsScript}
}
InitPage();
</script>`

  if (s.includes('</body>')) {
    return s.replace('</body>', `${inject}</body>`)
  }
  return s + inject
}
