import {useState} from "react";

export interface TabsProps {
  tabs: string[],
  defaultTab: string,
  children: React.ReactNode
}

// The site's underline tab row (ChipGroup's `underline` skin).
function Tabs({tabs, defaultTab, children}: TabsProps) {
  const [activeTab, setActiveTab] = useState<string>(defaultTab)
  return (
    <div className="flex flex-col">
      <div className="tabs-underline" role="tablist">
        {tabs.map((tab) => {
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              className={`tab-underline ${activeTab === tab ? 'selected' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          )
        })}
      </div>
      <div className="flex flex-col" role="tabpanel">
        { /* @ts-ignore */}
        {[...children][tabs.indexOf(activeTab)]}
      </div>
    </div>
  )
}

export default Tabs;
