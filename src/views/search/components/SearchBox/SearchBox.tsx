import {useState} from "react";
import Button, {ButtonColor} from "../../../../components/Button";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faSearch} from "@fortawesome/free-solid-svg-icons";

interface SearchBoxProps {
  callback: (value: string) => void;
  defaultValue?: string;
  className?: string;
}

function SearchBox({ callback, defaultValue, className }: SearchBoxProps) {
  const [value, setValue] = useState(defaultValue || '');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setValue(e.target.value);
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    callback(value);
  }

  return (
    <form onSubmit={handleSubmit} className={className}>
      <div className="ac-wrap">
        <FontAwesomeIcon icon={faSearch} className="ac-search-icon" aria-hidden="true"/>
        <input type="search" value={value} onChange={handleChange} aria-label="Search anime"
               placeholder="Search anime by title" className="ac-input"/>
      </div>
      <Button color={ButtonColor.blue} showLabel={true} type={"submit"} label={"Search"} onClick={() =>{}}/>
    </form>

  )
}

export { SearchBox as default}
export type { SearchBoxProps }