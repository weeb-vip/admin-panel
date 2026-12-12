import React, {useState, Fragment} from 'react'
import {Combobox, Transition} from '@headlessui/react'
import useSWR from 'swr'
import useDebounce from "./useDebounce";
import {useNavigate} from "react-router-dom";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faSearch} from "@fortawesome/free-solid-svg-icons";

interface ISearch<T> {
  searchFunction: (query: string) => Promise<T[]>
  mapFunction: (selectItem: (item: T) => void) => (item: T) => JSX.Element
  parseSearchResult: (result: T) => string
  className?: string
}

function Search<T>({searchFunction, mapFunction, parseSearchResult, className}: ISearch<T>) {
  const [selectedItem, setSelectedItem] = useState<T>({
    name: '',
  } as T)
  const [query, setQuery] = useState('')
  const debouncedSearch = useDebounce(query, 300);
  const {data: items, error} = useSWR(() => debouncedSearch || null, searchFunction)
  const navigate = useNavigate()

  return (
    <div className={className}>
      <Combobox value={selectedItem} onChange={setSelectedItem}>
        <div className="relative">
          <div className="ac-wrap">
            <FontAwesomeIcon icon={faSearch} className="ac-search-icon" aria-hidden="true"/>
            <Combobox.Input onChange={(event) => setQuery(event.target.value)}
                            displayValue={parseSearchResult}
                            className="ac-input"
                            onKeyUp={(e) => {
                              if (e.key === 'Enter') {
                                navigate(`/search?query=${query}`)
                              }
                            }}
            />
          </div>
          <Transition
            as={Fragment}
            leave="transition ease-in duration-100"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
            afterLeave={() => setQuery('')}
          >
            <Combobox.Options
              className="ac-panel weeb-floating">
              {items?.map((item: T, index: number) => (
                <Combobox.Option
                  key={index}
                  value={item}
                  className="ac-item"
                >
                  {mapFunction(setSelectedItem)(item)}
                </Combobox.Option>))}
            </Combobox.Options>
          </Transition>
        </div>
      </Combobox>
    </div>
  )
}

export default Search