import {Character} from "../../../services/api/details";
import Modal from "../../../components/Modal";
import {useState} from "react";

function Characters({characters}: { characters: Character[] }) {
  const [showModal, setShowModal] = useState(false)
  const [selectedCharacter, setSelectedCharacter] = useState<Character | null>(null)


  return (
    <div className="flex flex-row py-6 flex-grow">

      <div
        className={'w-full grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-6 cursor-pointer'}>
        {characters.map((character) => (
          <div className={'poster-card'}
               onClick={() => {
                 setSelectedCharacter(character)
                 setShowModal(true)
               }}
          >
            { /* @ts-ignore */}
            <img src={`${global.config.api_host}/character/${character.id}/artwork`}
              alt={character.id.toString()}
              className={"art w-full rounded-weeb shadow-weeb-card"}
              onError={({ currentTarget }) => {
                currentTarget.onerror = null; // prevents looping
                currentTarget.src="/assets/not found.jpg";
              }}
            />
            <span className="poster-card-title">{character.name}</span>
          </div>
        ))}
      </div>
      <Modal title={"Character"} isOpen={showModal} closeFn={() => setShowModal(false)}
             options={[
               {
                 label: "Close",
                 onClick: () => setShowModal(false)
               }
             ]}
      >
        <div className="flex flex-col gap-3">
          { /* @ts-ignore */}
          <img src={`${global.config.api_host}/character/${selectedCharacter?.id}/artwork`}
            alt={selectedCharacter?.id.toString()}
            className={"art w-[225px] rounded-weeb shadow-weeb-poster"}
            onError={({ currentTarget }) => {
              currentTarget.onerror = null; // prevents looping
              currentTarget.src="/assets/not found.jpg";
            }}
          />
          <span className="text-[15px] font-semibold">{selectedCharacter?.name}</span>

          <dl className="dl">
            <dt>Name</dt>
            <dd>{selectedCharacter?.name}</dd>

            <dt>Actor</dt>
            <dd>{selectedCharacter?.personName}</dd>
          </dl>
        </div>
      </Modal>
    </div>
  )
}

export default Characters