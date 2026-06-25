import { verifyCompanyFromJzsc, syncQualificationsFromJzsc } from '../server/platformService.js'

const code = process.argv[2] || '91350603062286892T'

async function main() {
  const v = await verifyCompanyFromJzsc(code)
  console.log('company:', v.company.name, v.qyId)
  const s = await syncQualificationsFromJzsc(code, { qyId: v.qyId })
  console.log(JSON.stringify(s, null, 2))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
