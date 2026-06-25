import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { BidNotice, CompanyProfile, CompanyQualification } from '@/types'
import type {
  BidDocAttachment,
  BidDocProject,
  BidDocSection,
  BidDocCheckReport,
  EpointTenderMeta,
} from '@/types/bidDocument'
import { createDefaultSections } from '@/lib/bidDoc/template'
import {
  autofillBidDocumentSections,
  createProjectMetaFromBid,
  touchProject,
} from '@/lib/bidDoc/autofill'
import { runBidDocumentCheck } from '@/lib/bidDoc/check'
import { importWordDirectory, importWordContentToSection } from '@/lib/bidDoc/wordImport'

function detectAttachmentType(file: File): BidDocAttachment['fileType'] {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (['doc', 'docx'].includes(ext)) return 'word'
  if (ext === 'pdf') return 'pdf'
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return 'image'
  if (['dwg', 'dxf'].includes(ext)) return 'cad'
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'excel'
  return 'other'
}

async function fileToAttachment(file: File): Promise<BidDocAttachment> {
  let dataUrl: string | undefined
  if (file.type.startsWith('image/')) {
    dataUrl = await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.readAsDataURL(file)
    })
  }
  return {
    id: `att-${crypto.randomUUID().slice(0, 8)}`,
    fileName: file.name,
    fileType: detectAttachmentType(file),
    mimeType: file.type,
    size: file.size,
    uploadedAt: new Date().toISOString(),
    dataUrl,
  }
}

interface BidDocStore {
  projectsByUser: Record<string, BidDocProject[]>
  getProjects: (phone: string | null) => BidDocProject[]
  getProject: (phone: string | null, projectId: string) => BidDocProject | undefined
  createProject: (
    phone: string,
    options: {
      bid?: BidNotice
      projectName?: string
      autofill?: boolean
      company: CompanyProfile
      qualifications: CompanyQualification[]
    },
  ) => string
  updateProject: (phone: string, project: BidDocProject) => void
  deleteProject: (phone: string, projectId: string) => void
  updateSection: (
    phone: string,
    projectId: string,
    sectionId: string,
    patch: Partial<Pick<BidDocSection, 'content' | 'title'>>,
  ) => void
  addAttachment: (
    phone: string,
    projectId: string,
    sectionId: string,
    file: File,
  ) => Promise<void>
  removeAttachment: (
    phone: string,
    projectId: string,
    sectionId: string,
    attachmentId: string,
  ) => void
  autofillProject: (
    phone: string,
    projectId: string,
    bid: BidNotice | undefined,
    company: CompanyProfile,
    qualifications: CompanyQualification[],
  ) => void
  checkProject: (
    phone: string,
    projectId: string,
    bid: BidNotice | undefined,
    qualifications: CompanyQualification[],
  ) => BidDocCheckReport | null
  importDirectory: (phone: string, projectId: string, file: File) => Promise<void>
  importSectionContent: (
    phone: string,
    projectId: string,
    sectionId: string,
    file: File,
  ) => Promise<void>
  importFromNdcf: (
    phone: string,
    projectId: string,
    data: {
      tenderMeta: EpointTenderMeta
      sections: BidDocSection[]
      projectName: string
      tenderer: string
      region: string
    },
    options?: { company: CompanyProfile; qualifications: CompanyQualification[]; bid?: BidNotice },
  ) => void
}

export const useBidDocStore = create<BidDocStore>()(
  persist(
    (set, get) => ({
      projectsByUser: {},

      getProjects: (phone) => {
        if (!phone) return []
        return get().projectsByUser[phone] ?? []
      },

      getProject: (phone, projectId) => {
        if (!phone) return undefined
        return get().projectsByUser[phone]?.find((p) => p.id === projectId)
      },

      createProject: (phone, options) => {
        const id = `proj-${crypto.randomUUID().slice(0, 8)}`
        const now = new Date().toISOString()
        const meta = options.bid ? createProjectMetaFromBid(options.bid) : null
        let sections = createDefaultSections()
        if (options.autofill !== false && options.bid) {
          sections = autofillBidDocumentSections(
            sections,
            options.bid,
            options.company,
            options.qualifications,
          )
        }
        const project: BidDocProject = {
          id,
          bidId: meta?.bidId,
          bidTitle: meta?.bidTitle ?? options.projectName ?? '新建工程',
          projectName: options.projectName ?? meta?.projectName ?? '新建投标文件工程',
          tenderer: meta?.tenderer ?? '—',
          region: meta?.region ?? options.company.region,
          bidOpenDate: meta?.bidOpenDate,
          status: 'draft',
          sections,
          createdAt: now,
          updatedAt: now,
          lastOpenedAt: now,
        }
        set((s) => ({
          projectsByUser: {
            ...s.projectsByUser,
            [phone]: [project, ...(s.projectsByUser[phone] ?? [])],
          },
        }))
        return id
      },

      updateProject: (phone, project) => {
        set((s) => ({
          projectsByUser: {
            ...s.projectsByUser,
            [phone]: (s.projectsByUser[phone] ?? []).map((p) =>
              p.id === project.id ? touchProject(project) : p,
            ),
          },
        }))
      },

      deleteProject: (phone, projectId) => {
        set((s) => ({
          projectsByUser: {
            ...s.projectsByUser,
            [phone]: (s.projectsByUser[phone] ?? []).filter((p) => p.id !== projectId),
          },
        }))
      },

      updateSection: (phone, projectId, sectionId, patch) => {
        const project = get().getProject(phone, projectId)
        if (!project) return
        const sections = project.sections.map((sec) =>
          sec.id === sectionId ? { ...sec, ...patch } : sec,
        )
        get().updateProject(phone, { ...project, sections, status: 'draft' })
      },

      addAttachment: async (phone, projectId, sectionId, file) => {
        const project = get().getProject(phone, projectId)
        if (!project) return
        const attachment = await fileToAttachment(file)
        const sections = project.sections.map((sec) =>
          sec.id === sectionId
            ? { ...sec, attachments: [...sec.attachments, attachment] }
            : sec,
        )
        get().updateProject(phone, { ...project, sections, status: 'draft' })
      },

      removeAttachment: (phone, projectId, sectionId, attachmentId) => {
        const project = get().getProject(phone, projectId)
        if (!project) return
        const sections = project.sections.map((sec) =>
          sec.id === sectionId
            ? {
                ...sec,
                attachments: sec.attachments.filter((a) => a.id !== attachmentId),
              }
            : sec,
        )
        get().updateProject(phone, { ...project, sections })
      },

      autofillProject: (phone, projectId, bid, company, qualifications) => {
        const project = get().getProject(phone, projectId)
        if (!project) return
        const sections = autofillBidDocumentSections(
          project.sections,
          bid,
          company,
          qualifications,
        )
        get().updateProject(phone, { ...project, sections, status: 'draft' })
      },

      checkProject: (phone, projectId, bid, qualifications) => {
        const project = get().getProject(phone, projectId)
        if (!project) return null
        const report = runBidDocumentCheck(project.sections, bid, qualifications)
        get().updateProject(phone, {
          ...project,
          checkReport: report,
          status: report.passed ? 'ready' : 'checked',
        })
        return report
      },

      importDirectory: async (phone, projectId, file) => {
        const project = get().getProject(phone, projectId)
        if (!project) return
        const sections = await importWordDirectory(file)
        get().updateProject(phone, { ...project, sections, status: 'draft' })
      },

      importSectionContent: async (phone, projectId, sectionId, file) => {
        const content = await importWordContentToSection(file)
        get().updateSection(phone, projectId, sectionId, { content })
      },

      importFromNdcf: (phone, projectId, data, options) => {
        const project = get().getProject(phone, projectId)
        if (!project) return
        let sections = data.sections
        if (options?.bid) {
          sections = autofillBidDocumentSections(
            sections,
            options.bid,
            options.company,
            options.qualifications,
          )
        }
        get().updateProject(phone, {
          ...project,
          projectName: data.projectName,
          bidTitle: data.projectName,
          tenderer: data.tenderer,
          region: data.region,
          tenderMeta: data.tenderMeta,
          sections,
          status: 'draft',
        })
      },
    }),
    { name: 'minjian-bid-doc-storage' },
  ),
)
