import type { Metadata } from "next";

const title = "The Human Capability Tree";

export const metadata: Metadata = {
  title,
  description:
    "Research notes and datasets for mapping how people gain access to capabilities like reliable electricity and voting across countries and over time.",
};

const datasets = [
  {
    heading: "Comparing countries",
    links: [
      ["UN Sustainable Development Goals database", "https://unstats.un.org/sdgs/indicators/en/"],
      ["HRMI Rights Tracker", "https://rightstracker.org/en"],
      ["HRMI data downloads", "https://humanrightsmeasurement.org/dataset-download/"],
      ["World Bank GDP per capita, adjusted for purchasing power", "https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.KD"],
      ["UNICEF household surveys", "https://mics.unicef.org/surveys"],
    ],
  },
  {
    heading: "Voting, civil liberties and law",
    links: [
      ["V-Dem country data", "https://www.v-dem.net/data/the-v-dem-dataset/"],
      ["V-Dem codebook, including suffrage (PDF)", "https://www.v-dem.net/documents/70/codebook_v16.pdf#page=51"],
      ["Equal Futures voting rights laws", "https://www.equalfutures.org/maps-data/data-download/voting-rights-data-download"],
      ["Comparative Constitutions Project", "https://comparativeconstitutionsproject.org/download-data/"],
      ["Women, Business and the Law", "https://wbl.worldbank.org/en/data/download-data"],
      ["World Justice Project Rule of Law Index", "https://worldjusticeproject.org/rule-of-law-index/"],
      ["UN Universal Human Rights Index", "https://uhri.ohchr.org/_next/our-data-api"],
    ],
  },
  {
    heading: "Electricity, water and food",
    links: [
      ["World Bank Multi-Tier Framework for Energy Access", "https://mtfenergyaccess.esmap.org/"],
      ["U.S. Residential Energy Consumption Survey", "https://www.eia.gov/consumption/residential/"],
      ["South Africa’s General Household Survey", "https://microdata.worldbank.org/catalog/6792"],
      ["South African municipal finances", "https://municipaldata.treasury.gov.za/"],
      ["WHO and UNICEF drinking water and sanitation data", "https://washdata.org/data/info/household"],
      ["WHO water and sanitation financing data", "https://glaas.who.int/"],
      ["World Bank Food Prices for Nutrition", "https://datacatalog.worldbank.org/search/dataset/0061222/food-prices-for-nutrition-fpn"],
      ["FAO hunger and food security data", "https://www.fao.org/measuring-hunger/en"],
    ],
  },
  {
    heading: "Health, education and work",
    links: [
      ["WHO universal health coverage data", "https://www.who.int/data/uhc-2025-technical-appendices-and-regional-data-tables"],
      ["WHO Global Health Expenditure Database", "https://apps.who.int/nha/database/"],
      ["UNESCO education data", "https://databrowser.uis.unesco.org/resources/bulk"],
      ["Equal Futures education laws", "https://www.equalfutures.org/maps-data/data-download/education-data-download"],
      ["ILOSTAT labor statistics", "https://ilostat.ilo.org/data/bulk/"],
    ],
  },
] as const;

const reading = [
  ["Human Rights Indicators — UN Human Rights Office (PDF)", "https://digitallibrary.un.org/record/765918/files/Human_rights_indicators_en.pdf#page=45"],
  ["How HRMI measures human rights", "https://humanrightsmeasurement.org/methodology/"],
  ["Human Rights Data for Everyone — Brook, Clay and Randolph (PDF)", "https://humanrightsmeasurement.org/wp-content/uploads/2020/01/Brook-Clay-Randolph-Journal-of-Human-Rights-2020-1.pdf"],
  ["Using Practitioner Surveys to Measure Human Rights — Clay et al. (PDF)", "https://humanrightsmeasurement.org/wp-content/uploads/2022/05/JPR-Manuscript-HRMI-CPR-2020.pdf"],
  ["The Multi-Tier Framework for Energy Access — World Bank (PDF)", "https://documents1.worldbank.org/curated/en/099040126145541234/pdf/P506480-7863d7c6-efa5-4e63-94eb-a2a86a8ef375.pdf"],
  ["South Africa’s free basic water and electricity policy", "https://www.gov.za/faq/government-services/how-do-i-access-free-basic-municipal-services"],
  ["Mazibuko v. City of Johannesburg — South Africa’s Constitutional Court", "https://collections.concourt.org.za/items/6acc38ea-164a-4927-ba45-ac6a79d47be1/full"],
  ["Poverty and Famines — Amartya Sen", "https://academic.oup.com/book/32827"],
  ["The Cost of Rights — Stephen Holmes and Cass Sunstein", "https://hls.harvard.edu/bibliography/the-cost-of-rights-why-liberty-depends-on-taxes/"],
  ["A View That Hardly Anyone Embraces — Tyler Cowen", "https://marginalrevolution.com/marginalrevolution/2023/03/a-view-that-hardly-anyone-embraces.html"],
  ["The Case for the Longer Term — Tyler Cowen", "https://www.cato-unbound.org/2019/01/09/tyler-cowen/case-longer-term/"],
] as const;

function LinkList({ links }: { links: readonly (readonly [string, string])[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 text-[15px] leading-relaxed marker:text-muted-foreground">
      {links.map(([label, href]) => (
        <li key={href}>
          <a
            className="text-blue-800 underline decoration-blue-800/30 underline-offset-4 hover:decoration-current focus-visible:outline-offset-4"
            href={href}
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function CapabilitiesPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-10 px-5 py-10 sm:px-8 sm:py-16">
      <header className="max-w-2xl space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h1>
        <p className="leading-7">
          I keep picturing a tech tree like the ones in strategy games, but for
          real countries. Each node would represent something people can do,
          like cast a vote or afford to keep the lights on. I want to pick a
          country, drag a slider back a hundred years and see who had those
          options then.
        </p>
        <p className="leading-7">
          Say one country subsidizes electricity and another figures out how to
          make it really cheap. If everyone in both places can count on having
          power, I’d fill in the same node with different colors to show how
          they got there.
        </p>
        <p className="leading-7">
          What I’m curious about is whether a country that makes one capability
          a priority gets a lasting head start. What else gets easier or harder
          along the way? Here’s what I’m digging through so far.
        </p>
      </header>
      <section>
        <h2 className="mb-5 text-2xl font-semibold tracking-tight">Datasets</h2>
        <div className="grid gap-8 md:grid-cols-2">
          {datasets.map(({ heading, links }) => (
            <div key={heading}>
              <h3 className="mb-3 font-semibold">{heading}</h3>
              <LinkList links={links} />
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-2xl font-semibold tracking-tight">Papers and other reading</h2>
        <LinkList links={reading} />
      </section>
    </main>
  );
}
