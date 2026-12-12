import React from "react";
import algoliasearch from "algoliasearch/lite";
import {createAutocomplete} from '@algolia/autocomplete-core';
import {getAlgoliaResults} from '@algolia/autocomplete-preset-algolia';
import {faSearch} from "@fortawesome/free-solid-svg-icons";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {useNavigate} from "react-router-dom";
import {format, isValid} from "date-fns";


const searchClient = algoliasearch(
  'A2HF2P5C6X',
  '45216ed5ac3f9e0a478d3c354d353d58'
);

export function Autocomplete({selectedFunction, placeholder = 'Search anime'}: { selectedFunction: (item: any) => void, placeholder?: string }) {
  const navigate = useNavigate();

  // (1) Create a React state.
  const [autocompleteState, setAutocompleteState] = React.useState({});
  const inputRef = React.useRef(null);
  const formRef = React.useRef(null);
  const panelRef = React.useRef(null);


  const autocomplete = React.useMemo(
    () =>
      createAutocomplete({
        onStateChange({state}) {
          // (2) Synchronize the Autocomplete state with the React state.
          setAutocompleteState(state);
        },
        // @ts-ignore
        getSources() {
          return [
            // (3) Use an Algolia index source.
            {
              sourceId: 'data',
              getItemInputValue({item}) {
                return item.title_en;
              },
              getItems({query}) {
                return getAlgoliaResults({
                  searchClient,
                  queries: [
                    {
                      indexName: 'anime',
                      query,
                      params: {
                        hitsPerPage: 20,
                        highlightPreTag: '<mark>',
                        highlightPostTag: '</mark>',
                      },
                    },
                  ],
                });
              },
              getItemUrl({item}) {
                return item;
              },
            },
          ];
        },
      }),
    []
  );

  const {getEnvironmentProps} = autocomplete;
  React.useEffect(() => {
    if (!(formRef.current && panelRef.current && inputRef.current)) {
      return;
    }

    const {onTouchStart, onTouchMove, onMouseDown} = getEnvironmentProps({
      formElement: formRef.current,
      panelElement: panelRef.current,
      inputElement: inputRef.current,
    });

    window.addEventListener('touchstart', onTouchStart);
    window.addEventListener('touchmove', onTouchMove);
    window.addEventListener('mousedown', onMouseDown);

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('mousedown', onMouseDown);
    };
    // @ts-ignore
  }, [getEnvironmentProps, autocompleteState.isOpen]);

  // @ts-ignore
  const collections: any[] = autocompleteState.collections || []
  // @ts-ignore
  const panelOpen = Boolean(autocompleteState.isOpen) && collections.some((c) => c.items.length > 0)

  return (
    <div
      className="ac-wrap" {...autocomplete.getRootProps({})}
      ref={formRef}
    >
      <FontAwesomeIcon icon={faSearch} className="ac-search-icon" aria-hidden="true"/>
      {/* @ts-ignore */}
      <input
        className="ac-input"
        // @ts-ignore
        {...autocomplete.getInputProps({})}
        placeholder={placeholder}
        ref={inputRef}/>
      {/* @ts-ignore */}
      <div className={`ac-panel weeb-floating ${panelOpen ? '' : 'hidden'}`}
           {...autocomplete.getPanelProps({})}>
        {/* @ts-ignore */}
        {autocompleteState.isOpen && collections.map((collection: any, index: number) => {
          const {source, items} = collection;

          return (
            <div key={`source-${index}`} className="aa-Source" ref={panelRef}>
              {items.length > 0 && (
                <ul className="aa-List" {...autocomplete.getListProps()}>
                  {/* @ts-ignore */}
                  {items.filter((item) => isValid(new Date(item.start_date))).map((item: any) => (
                    // @ts-ignore
                    <li
                      key={item.objectID}
                      className="ac-item"
                      {...autocomplete.getItemProps({
                        item,
                        source,
                      })}
                      onClick={() => {
                        autocomplete.setIsOpen(false)
                        autocomplete.setQuery('')
                        selectedFunction(item)
                        // navigate(`/show/${item.id ? encodeURIComponent(item.id) : ''}`)
                      }}
                    >
                      <img
                        src={`https://cdn.weeb.vip/weeb/${item.id}`}
                        alt=""
                        className="ac-item-art"
                        onError={({ currentTarget }) => {
                          currentTarget.onerror = null; // prevents looping
                          currentTarget.src="/assets/not found.jpg";
                        }}
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="ac-item-title">{item.title_en}</span>
                        <span className="ac-item-sub">{isValid(new Date(item.start_date)) ? format(new Date(item.start_date), "yyyy") : ''}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );


}
