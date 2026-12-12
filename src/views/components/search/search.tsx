import {useState} from "react";
import useDebounce from "../../../components/Search/useDebounce";
import {useQuery} from "@tanstack/react-query";
import {Combobox, ComboboxInput, ComboboxOptions} from "@headlessui/react";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faSearch} from "@fortawesome/free-solid-svg-icons";

function Search<T>({searchFunction, mapFunction, selectFunction}: { selectFunction: any, searchFunction: any, mapFunction: any}) {
  const [query, setQuery] = useState<string>('')
  const debouncedSearch = useDebounce(query, 300);
  const {
    data,
    isLoading: isLoading,
  } = useQuery<T>({
    ...searchFunction(query),
    enabled: Boolean(query)
  })
  const [selected, setSelected] = useState<string>('')

  const onSelected = (value: string) => {
    setSelected(value)
    selectFunction(value)
  }

  return (
    <div className={"flex flex-col w-full"}>
        <Combobox value={selected} onChange={onSelected}>
          <div className="ac-wrap">
            <FontAwesomeIcon icon={faSearch} className="ac-search-icon" aria-hidden="true"/>
            <ComboboxInput
              aria-label="Search TheTVDB"
              placeholder="Search TheTVDB by title"
              className="ac-input"
              displayValue={(value: any) => value?.title}
              onChange={(event) => setQuery(event.target.value)}
            />
            {isLoading && Boolean(query) && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-weeb-accent-text">
                <span className="btn-spinner" style={{width: 14, height: 14}} aria-hidden="true"/>
              </span>
            )}
          </div>
          <ComboboxOptions anchor={{to: 'bottom start', gap: 6}} className="combo-options weeb-floating">
            {mapFunction(data)}
          </ComboboxOptions>
        </Combobox>
      </div>

  );
}

export default Search;