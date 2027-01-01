import type { CompanySearchResult } from "@/types/company"

export function ListingMeta({ company }: { company: CompanySearchResult }) {
  return (
    <span className="block break-words">
      <span className="font-mono text-[12px] text-[#1C3558]">{company.ticker}</span>
      <span className="font-sans text-[12px] text-[#5F5D55]">
        {" · "}{company.exchange || "Exchange not listed"}
        {company.sector && <> · {company.sector}</>}
      </span>
    </span>
  )
}
