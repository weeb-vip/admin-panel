import {Trailer} from "../../../services/api/details";

function Trailers({ trailers }: { trailers: Trailer[] }) {
  return (
    <div className="flex flex-col py-6 flex-grow">
      <div className={'grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-6'}>
        {trailers.map((trailer) => (
          <div className={'flex flex-col gap-2'}>
            <iframe
              className={'aspect-video w-full rounded-weeb bg-weeb-surface shadow-weeb-card'}
              src={trailer.url.replace('watch?v=', 'embed/')}
              title={trailer.name}
              allowFullScreen
            />
            <span className="poster-card-title">{trailer.name}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default Trailers