import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { request } from 'graphql-request';
import { queryAnimeBySeasons } from '../../services/api/graphql/queries';
import { AnimeBySeasonsQuery, TheTvdbAnime } from '../../gql/graphql';
import { findSameEntity } from '../../services/autolink';
import { mutateSaveLink, fetchTheTVDBEpisodes, getAnimeBySeason, getSavedLinks, querySyncLink } from '../../services/queries';
import Button, { ButtonColor } from '../../components/Button';
import Loader from '../../components/Loader';
import { getSafeImageUrl } from '../../services/image-utils';
import { format, parse as ParseDate } from 'date-fns';
import Search from '../components/search/search';
import { SearchTheTvdbQuery } from '../../gql/graphql';
import { getSearchResults } from '../../services/queries';
import { ComboboxOption } from '@headlessui/react';
import SortableTable, { SortableColumn, FilterConfig } from '../../components/SortableTable';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRotateRight } from '@fortawesome/free-solid-svg-icons';
import PageHeader from '../../components/PageHeader';
import Chip, { ChipTone } from '../../components/Chip';
import SectionHeader from '../../components/SectionHeader';

/** An anime's display title, English first; '' when it has none. */
function titleOf(anime: any): string {
  return anime?.titleEn || anime?.titleJp || '';
}

interface LinkingResult {
  animeId: string;
  animeTitle: string;
  tvdbId?: string;
  tvdbTitle?: string;
  tvdbImage?: string;
  season?: number;
  status: 'pending' | 'linking' | 'success' | 'failed' | 'manual' | 'already_linked';
  message?: string;
}

// Success (matched, not saved yet) is the one green state; already linked is
// done and quiet, so it takes the accent rather than a second green.
const STATUS_TONE: Record<LinkingResult['status'], ChipTone> = {
  pending: 'neutral',
  linking: 'amber',
  success: 'green',
  failed: 'red',
  manual: 'neutral',
  already_linked: 'accent',
};

interface ProgressStats {
  total: number;
  processed: number;
  remaining: number;
  successful: number;
  failed: number;
  skipped: number;
  startTime: number;
  currentAnime?: string;
  processingTimes: number[]; // Array of recent processing times in ms
  lastProcessedTime: number; // Timestamp when last item was processed
}

function SeasonalLinking() {
  // Season selection state
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const currentSeason = currentMonth <= 2 ? 'WINTER' : currentMonth <= 5 ? 'SPRING' : currentMonth <= 8 ? 'SUMMER' : 'FALL';

  // ?season=WINTER_2027 (from the Overview's backlog card) picks the season.
  const [searchParams] = useSearchParams();
  const seasonParam = searchParams.get('season');
  const [selectedSeason, setSelectedSeason] = useState<string>(
    seasonParam && /^(WINTER|SPRING|SUMMER|FALL)_\d{4}$/.test(seasonParam) ? seasonParam : `${currentSeason}_${currentYear}`
  );
  const [linkingResults, setLinkingResults] = useState<Record<string, LinkingResult>>({});
  const [currentProcessingId, setCurrentProcessingId] = useState<string | null>(null);
  const [isAutoLinkingAll, setIsAutoLinkingAll] = useState<boolean>(false);
  const [progressStats, setProgressStats] = useState<ProgressStats | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const stopAutoLinking = useRef<boolean>(false);
  const [manualSearchAnime, setManualSearchAnime] = useState<any>(null);
  const [selectedTVDBForManual, setSelectedTVDBForManual] = useState<TheTvdbAnime | null>(null);
  const [selectedSeasonForManual, setSelectedSeasonForManual] = useState<number>(1);

  // Table columns configuration
  const columns: SortableColumn<any>[] = [
    {
      key: 'anime',
      label: 'Anime',
      sortable: true,
      filterable: true,
      filterType: 'text',
      getFilterValue: (anime) => anime.titleEn || anime.titleJp || '',
      sortFn: (a, b) => (a.titleEn || a.titleJp || '').localeCompare(b.titleEn || b.titleJp || '')
    },
    {
      key: 'airDate',
      label: 'Air Date',
      sortable: true,
      sortFn: (a, b) => {
        const dateA = a.startDate ? new Date(a.startDate).getTime() : 0;
        const dateB = b.startDate ? new Date(b.startDate).getTime() : 0;
        return dateA - dateB;
      }
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      filterable: true,
      filterType: 'select',
      filterOptions: [
        { value: 'pending', label: 'Pending' },
        { value: 'already_linked', label: 'Linked' },
        { value: 'success', label: 'Success' },
        { value: 'failed', label: 'Failed' },
        { value: 'linking', label: 'Linking' }
      ],
      getFilterValue: (anime) => linkingResults[anime.id]?.status || 'pending',
      sortFn: (a, b) => {
        const statusA = linkingResults[a.id]?.status || 'pending';
        const statusB = linkingResults[b.id]?.status || 'pending';
        return statusA.localeCompare(statusB);
      }
    },
    {
      key: 'tvdbMatch',
      label: 'TVDB Match',
      sortable: true,
      filterable: true,
      filterType: 'text',
      getFilterValue: (anime) => linkingResults[anime.id]?.tvdbTitle || '',
      sortFn: (a, b) => {
        const titleA = linkingResults[a.id]?.tvdbTitle || '';
        const titleB = linkingResults[b.id]?.tvdbTitle || '';
        return titleA.localeCompare(titleB);
      }
    },
    {
      key: 'tvdbImage',
      label: 'TVDB Image',
      sortable: false
    },
    {
      key: 'season',
      label: 'Season',
      sortable: true,
      filterable: true,
      filterType: 'text',
      getFilterValue: (anime) => (linkingResults[anime.id]?.season || '').toString(),
      sortFn: (a, b) => {
        const seasonA = linkingResults[a.id]?.season || 0;
        const seasonB = linkingResults[b.id]?.season || 0;
        return seasonA - seasonB;
      }
    },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false
    }
  ];

  const renderRow = (anime: any, index: number) => {
    const result = linkingResults[anime.id] || {};
    const isProcessing = currentProcessingId === anime.id;

    return (
      <tr key={anime.id}>
        <td>
          <div className="flex items-center gap-3 min-w-[14rem]">
            <img
              src={anime.imageUrl || getSafeImageUrl(anime.id, 'weeb')}
              alt=""
              className="art w-9"
              onError={({currentTarget}) => {
                currentTarget.onerror = null;
                currentTarget.src = "/assets/not found.jpg";
              }}
            />
            <div className="min-w-0">
              <div className="font-medium leading-snug">{anime.titleEn || anime.titleJp}</div>
              <div className="num text-weeb-fg-muted mt-0.5">{anime.id}</div>
            </div>
          </div>
        </td>
        <td className="num text-weeb-fg-secondary whitespace-nowrap">
          {anime.startDate ? format(new Date(anime.startDate), 'yyyy-MM-dd') : 'N/A'}
        </td>
        <td>
          {isProcessing ? (
            <Chip tone="amber" size="sm" live>Processing</Chip>
          ) : (
            <Chip size="sm" dot tone={STATUS_TONE[(result.status || 'pending') as LinkingResult['status']]}>
              {result.status === 'already_linked' ? 'Linked' : result.status || 'Pending'}
            </Chip>
          )}
        </td>
        <td className="text-weeb-fg-secondary">
          {result.tvdbTitle || <span className="text-weeb-fg-muted">–</span>}
        </td>
        <td>
          {result.tvdbImage ? (
            <img
              src={result.tvdbImage}
              alt={result.tvdbTitle || 'TVDB Match'}
              className="art w-10"
              onError={({currentTarget}) => {
                currentTarget.onerror = null;
                currentTarget.src = "/assets/not found.jpg";
              }}
            />
          ) : result.status === 'already_linked' && result.tvdbId ? (
            <div className="art w-10 inline-flex items-center justify-center text-center num !text-[10px] text-weeb-fg-muted border border-weeb-border">
              {result.tvdbId}
            </div>
          ) : (
            <span className="text-weeb-fg-muted">–</span>
          )}
        </td>
        <td className="num text-weeb-fg-secondary">
          {result.season || <span className="text-weeb-fg-muted">–</span>}
        </td>
        <td>
          <div className="flex gap-1.5">
            {result.status !== 'success' && result.status !== 'already_linked' && (
              <Button
                color={ButtonColor.transparent}
                showLabel={true}
                label="Auto"
                onClick={() => attemptAutoLink(anime)}
                disabled={isProcessing}
                size="xs"
              />
            )}
            {result.status !== 'already_linked' && (
              <Button
                color={ButtonColor.transparent}
                showLabel={true}
                label="Manual"
                onClick={() => {
                  setManualSearchAnime(anime);
                  setSelectedTVDBForManual(null);
                  setSelectedSeasonForManual(1);
                }}
                size="xs"
              />
            )}
            {result.status === 'success' && (
              <Button
                color={ButtonColor.green}
                showLabel={true}
                label="Save"
                onClick={() => saveLink(anime.id)}
                size="xs"
              />
            )}
            {result.status === 'already_linked' && (
              <Button
                color={ButtonColor.transparent}
                showLabel={true}
                label="Re-link"
                onClick={() => {
                  setManualSearchAnime(anime);
                  setSelectedTVDBForManual(null);
                  setSelectedSeasonForManual(result.season || 1);
                }}
                size="xs"
              />
            )}
          </div>
          {result.message && (
            <div className="text-xs text-weeb-fg-muted mt-1.5 max-w-[22rem]">{result.message}</div>
          )}
        </td>
      </tr>
    );
  };

  // Generate season options for dropdown
  const generateSeasonOptions = () => {
    const options = [];
    const seasons = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];

    for (let year = currentYear + 1; year >= 2000; year--) {
      for (const season of seasons) {
        options.push(`${season}_${year}`);
        if (options.length >= 50) return options; // Limit to last 50 seasons
      }
    }
    return options;
  };

  // Fetch anime for selected season
  const { data: animeData, isLoading: isLoadingAnime, error: queryError, refetch } = useQuery({
    ...getAnimeBySeason(selectedSeason),
    enabled: !!selectedSeason,
  });

  // Debug logging
  useEffect(() => {
    console.log('Selected season:', selectedSeason);
    console.log('Query loading:', isLoadingAnime);
    console.log('Query error:', queryError);
    console.log('Query data:', animeData);
  }, [selectedSeason, isLoadingAnime, queryError, animeData]);

  // Fetch saved links to check what's already linked
  const { data: savedLinksData } = useQuery({
    ...getSavedLinks(),
    cacheTime: 0
  });

  // Query for TVDB episodes when manual linking
  const { data: tvdbEpisodes } = useQuery({
    queryKey: ['tvdbEpisodes', selectedTVDBForManual?.id],
    queryFn: () => fetchTheTVDBEpisodes(selectedTVDBForManual!.id).queryFn(),
    enabled: !!selectedTVDBForManual?.id,
  });

  // Real-time timer for progress display
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (isAutoLinkingAll && progressStats) {
      interval = setInterval(() => {
        setCurrentTime(Date.now());
      }, 1000);
    }

    return () => {
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [isAutoLinkingAll, progressStats]);

  // Initialize results when anime data changes
  useEffect(() => {
    if (animeData?.animeBySeasons && savedLinksData) {
      const initialResults: Record<string, LinkingResult> = {};

      // Create a map of already linked anime IDs
      const linkedAnimeIds = new Set(
        savedLinksData.getSavedLinks?.map(link => link.animeID) || []
      );

      animeData.animeBySeasons.forEach((anime: any) => {
        if (!linkingResults[anime.id]) {
          const existingLink = savedLinksData.getSavedLinks?.find(
            link => link.animeID === anime.id
          );

          if (existingLink) {
            // Anime is already linked
            initialResults[anime.id] = {
              animeId: anime.id,
              animeTitle: titleOf(anime),
              status: 'already_linked',
              tvdbId: existingLink.thetvdbID,
              season: existingLink.season,
              message: `Already linked to TVDB ID: ${existingLink.thetvdbID} (Season ${existingLink.season})`,
            };
          } else {
            // Anime is not linked yet
            initialResults[anime.id] = {
              animeId: anime.id,
              animeTitle: titleOf(anime),
              status: 'pending',
            };
          }
        }
      });
      setLinkingResults(prev => ({ ...prev, ...initialResults }));
    }
  }, [animeData, savedLinksData]);

  // Auto-link single anime
  const attemptAutoLink = async (anime: any) => {
    setCurrentProcessingId(anime.id);
    setLinkingResults(prev => ({
      ...prev,
      // The title is set here too, not only by the initial-results effect:
      // that effect waits for the saved links, and when they are slow or fail
      // a result without animeTitle reached saveLink, which sent no name and
      // the API (name: String!) refused it.
      [anime.id]: { ...prev[anime.id], animeId: anime.id, animeTitle: titleOf(anime), status: 'linking' }
    }));

    try {
      // Pre-validate anime data for better error messages
      if (!anime.titleEn && !anime.titleJp) {
        setLinkingResults(prev => ({
          ...prev,
          [anime.id]: {
            ...prev[anime.id],
            status: 'failed',
            message: 'Failed: No title available for search',
          }
        }));
        setCurrentProcessingId(null);
        return;
      }

      if (!anime.startDate) {
        setLinkingResults(prev => ({
          ...prev,
          [anime.id]: {
            ...prev[anime.id],
            status: 'failed',
            message: 'Failed: No start date available for date matching',
          }
        }));
        setCurrentProcessingId(null);
        return;
      }

      const result = await findSameEntity(anime.id);

      if (result.matched) {
        const matchMethod = result.searchMethod ? ` via ${result.searchMethod}` : '';
        const searchInfo = result.searchQuery ? ` (searched: "${result.searchQuery}")` : '';

        setLinkingResults(prev => ({
          ...prev,
          [anime.id]: {
            ...prev[anime.id],
            status: 'success',
            tvdbId: result.item.id,
            tvdbTitle: result.item.translations?.find((t: any) => t?.key === "eng")?.value || result.item.title,
            tvdbImage: result.item.image,
            season: parseInt(result.season, 10),
            message: `✅ Matched: ${result.item.title} - Season ${result.season}${matchMethod}${searchInfo}`,
          }
        }));
      } else {
        const expectedDate = anime.startDate ? format(new Date(anime.startDate), 'yyyy-MM-dd') : 'Unknown';

        let message = `Failed: No TVDB match. Expected: ${expectedDate}`;

        if (result.candidates.length > 0) {
          const candidateDetails = result.candidates.slice(0, 3).map(c => {
            const seasonDates = Object.entries(c.seasons)
              .map(([s, d]) => `S${s}: ${d}`)
              .join(', ');
            return `"${c.tvdbTitle}" (${seasonDates})`;
          }).join(' | ');
          message += ` · TVDB had: ${candidateDetails}`;
        } else {
          message += ' · No TVDB results found';
        }

        setLinkingResults(prev => ({
          ...prev,
          [anime.id]: {
            ...prev[anime.id],
            status: 'failed',
            message,
          }
        }));
      }
    } catch (error: any) {
      let errorMessage = `Error: ${error.message}`;

      // Provide more specific error messages based on error type
      if (error.message?.includes('network') || error.message?.includes('fetch')) {
        errorMessage = 'Failed: Network error - unable to connect to TVDB API';
      } else if (error.message?.includes('timeout')) {
        errorMessage = 'Failed: Request timeout - TVDB API took too long to respond';
      } else if (error.message?.includes('404')) {
        errorMessage = 'Failed: Anime not found in database';
      } else if (error.message?.includes('401') || error.message?.includes('403')) {
        errorMessage = 'Failed: API authentication error';
      }

      setLinkingResults(prev => ({
        ...prev,
        [anime.id]: {
          ...prev[anime.id],
          status: 'failed',
          message: errorMessage,
        }
      }));
    }

    setCurrentProcessingId(null);
  };

  // Auto-link all anime
  const autoLinkAll = async () => {
    setIsAutoLinkingAll(true);
    stopAutoLinking.current = false;
    const animeList = animeData?.animeBySeasons || [];

    // Filter to only process pending anime
    const pendingAnime = animeList.filter(anime => {
      const status = linkingResults[anime.id]?.status;
      return status !== 'success' && status !== 'already_linked';
    });

    // Initialize progress stats
    const startTime = Date.now();
    setProgressStats({
      total: pendingAnime.length,
      processed: 0,
      remaining: pendingAnime.length,
      successful: 0,
      failed: 0,
      skipped: 0,
      startTime,
      currentAnime: pendingAnime[0]?.titleEn || pendingAnime[0]?.titleJp || 'Unknown',
      processingTimes: [],
      lastProcessedTime: startTime
    });

    let processed = 0;
    let successful = 0;
    let failed = 0;

    for (const anime of pendingAnime) {
      // Check if we should stop
      if (stopAutoLinking.current) {
        break;
      }

      // Update current anime being processed
      setProgressStats(prev => prev ? {
        ...prev,
        currentAnime: anime.titleEn || anime.titleJp || 'Unknown'
      } : null);

      // Process the anime
      const initialStatus = linkingResults[anime.id]?.status;
      await attemptAutoLink(anime);

      processed++;

      // Wait for state to update and check the specific anime's result
      await new Promise(resolve => setTimeout(resolve, 100));

      // Get the latest state by creating a new function that has access to current state
      setLinkingResults(currentResults => {
        const updatedResult = currentResults[anime.id];
        const allResults = Object.values(currentResults);
        const currentSuccessful = allResults.filter(r => r.status === 'success').length;
        const currentFailed = allResults.filter(r => r.status === 'failed').length;

        // Calculate processing time for this item
        const now = Date.now();

        // Update progress stats with real-time counts and ETA calculation
        setProgressStats(prev => {
          if (!prev) return null;

          // Calculate processing time (skip first item since we don't have a baseline)
          const processingTime = processed > 0 ? now - prev.lastProcessedTime : 0;

          // Keep only the last 5 processing times for moving average (exclude 0 times)
          const newProcessingTimes = processingTime > 0
            ? [...prev.processingTimes, processingTime].slice(-5)
            : prev.processingTimes;

          return {
            ...prev,
            processed,
            remaining: pendingAnime.length - processed,
            successful: currentSuccessful,
            failed: currentFailed,
            processingTimes: newProcessingTimes,
            lastProcessedTime: now
          };
        });

        return currentResults; // Return unchanged state
      });

      // No delay needed - just process one by one
    }

    setIsAutoLinkingAll(false);
    setProgressStats(null);
    stopAutoLinking.current = false;
  };

  // The name saveLink requires: the result's title, else the anime's own.
  const nameFor = (animeId: string, result: LinkingResult): string =>
    result.animeTitle || titleOf(animeData?.animeBySeasons?.find((a: any) => a?.id === animeId)) || animeId;

  // Save a link
  const saveLink = async (animeId: string) => {
    const result = linkingResults[animeId];
    if (!result || !result.tvdbId || !result.season) return;

    try {
      await mutateSaveLink(animeId, result.tvdbId, result.season, nameFor(animeId, result)).queryFn();
      setLinkingResults(prev => ({
        ...prev,
        [animeId]: {
          ...prev[animeId],
          message: 'Link saved successfully!',
        }
      }));
    } catch (error: any) {
      setLinkingResults(prev => ({
        ...prev,
        [animeId]: {
          ...prev[animeId],
          message: `Save failed: ${error.message}`,
        }
      }));
    }
  };

  // Save all successful links
  const saveAllSuccesses = async () => {
    const successfulLinks = Object.entries(linkingResults).filter(([_, result]) => result.status === 'success');

    if (successfulLinks.length === 0) return;

    let savedCount = 0;
    let failedCount = 0;

    for (const [animeId, result] of successfulLinks) {
      if (!result.tvdbId || !result.season) continue;

      try {
        await mutateSaveLink(animeId, result.tvdbId, result.season, nameFor(animeId, result)).queryFn();
        setLinkingResults(prev => ({
          ...prev,
          [animeId]: {
            ...prev[animeId],
            message: 'Link saved successfully!',
          }
        }));
        savedCount++;
      } catch (error: any) {
        setLinkingResults(prev => ({
          ...prev,
          [animeId]: {
            ...prev[animeId],
            message: `Save failed: ${error.message}`,
          }
        }));
        failedCount++;
      }
    }

    // Show summary message
    const message = failedCount > 0
      ? `Saved ${savedCount} links successfully, ${failedCount} failed`
      : `Successfully saved all ${savedCount} links!`;

    alert(message);
  };

  // Sync all linked anime
  const syncAllLinked = async () => {
    const linkedAnime = Object.entries(linkingResults).filter(([_, result]) => result.status === 'already_linked');

    if (linkedAnime.length === 0) return;

    let syncedCount = 0;
    let failedCount = 0;

    for (const [animeId, result] of linkedAnime) {
      // Find the corresponding saved link for this anime
      const savedLink = savedLinksData?.getSavedLinks?.find(link => link.animeID === animeId);

      if (!savedLink) {
        console.warn(`No saved link found for anime ID: ${animeId}`);
        failedCount++;
        continue;
      }

      try {
        await querySyncLink().queryFn(savedLink.id);
        setLinkingResults(prev => ({
          ...prev,
          [animeId]: {
            ...prev[animeId],
            message: 'Synced successfully!',
          }
        }));
        syncedCount++;
      } catch (error: any) {
        setLinkingResults(prev => ({
          ...prev,
          [animeId]: {
            ...prev[animeId],
            message: `Sync failed: ${error.message}`,
          }
        }));
        failedCount++;
      }
    }

    // Show summary message
    const message = failedCount > 0
      ? `Synced ${syncedCount} anime successfully, ${failedCount} failed`
      : `Successfully synced all ${syncedCount} linked anime!`;

    alert(message);
  };

  // Save manual link
  const saveManualLink = async () => {
    if (!manualSearchAnime || !selectedTVDBForManual) return;

    try {
      await mutateSaveLink(
        manualSearchAnime.id,
        selectedTVDBForManual.id,
        selectedSeasonForManual,
        titleOf(manualSearchAnime) || manualSearchAnime.id
      ).queryFn();

      setLinkingResults(prev => ({
        ...prev,
        [manualSearchAnime.id]: {
          ...prev[manualSearchAnime.id],
          status: 'success',
          tvdbId: selectedTVDBForManual.id,
          tvdbTitle: selectedTVDBForManual.translations?.find((t: any) => t?.key === "eng")?.value || selectedTVDBForManual.title,
          tvdbImage: selectedTVDBForManual.image,
          season: selectedSeasonForManual,
          message: 'Manual link saved successfully!',
        }
      }));

      setManualSearchAnime(null);
      setSelectedTVDBForManual(null);
    } catch (error: any) {
      alert(`Failed to save: ${error.message}`);
    }
  };

  const countOf = (status: LinkingResult['status']) =>
    Object.values(linkingResults).filter(r => r.status === status).length

  return (
    <div>
        <PageHeader
          title="Seasonal linking"
          description="Link every anime in a season to TheTVDB in one pass, then save the matches."
        />

        {/* Season Selection */}
        <div className="panel mb-4">
          <div className="panel-body flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="field-label" htmlFor="season-select">Season</label>
                <select
                  id="season-select"
                  value={selectedSeason}
                  onChange={(e) => setSelectedSeason(e.target.value)}
                  className="field w-44"
                >
                  {generateSeasonOptions().map(season => (
                    <option key={season} value={season}>{season.replace('_', ' ')}</option>
                  ))}
                </select>
              </div>
              <Button
                color={ButtonColor.transparent}
                showLabel={true}
                label="Refresh"
                onClick={() => refetch()}
                icon={<FontAwesomeIcon icon={faArrowRotateRight}/>}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAutoLinkingAll ? (
                <Button
                  color={ButtonColor.red}
                  showLabel={true}
                  label="Stop auto-linking"
                  onClick={() => {
                    stopAutoLinking.current = true;
                    setIsAutoLinkingAll(false);
                  }}
                />
              ) : (
                <>
                  <Button
                    color={ButtonColor.green}
                    showLabel={true}
                    label="Auto-link all"
                    onClick={autoLinkAll}
                    disabled={currentProcessingId !== null}
                  />
                  <Button
                    color={ButtonColor.transparent}
                    showLabel={true}
                    label="Save all"
                    onClick={saveAllSuccesses}
                    disabled={currentProcessingId !== null || countOf('success') === 0}
                  />
                  <Button
                    color={ButtonColor.transparent}
                    showLabel={true}
                    label="Sync all"
                    onClick={syncAllLinked}
                    disabled={currentProcessingId !== null || countOf('already_linked') === 0}
                  />
                </>
              )}
            </div>
          </div>
          <div className="panel-foot flex flex-wrap gap-2" aria-label="Counts">
            <Chip size="sm" count={animeData?.animeBySeasons?.length || 0}>Total</Chip>
            <Chip size="sm" tone="accent" dot count={countOf('already_linked')}>Linked</Chip>
            <Chip size="sm" dot count={countOf('pending')}>Pending</Chip>
            <Chip size="sm" tone="green" dot count={countOf('success')}>Success</Chip>
            <Chip size="sm" tone="red" dot count={countOf('failed')}>Failed</Chip>
          </div>
        </div>

        {/* Compact Progress Panel */}
        {isAutoLinkingAll && progressStats && (
          <div className="panel mb-4 px-5 py-3" role="status">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 mb-2.5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                <span className="font-semibold text-weeb-fg">
                  <span className="num !text-[13px]">{Math.round((progressStats.processed / progressStats.total) * 100)}%</span> complete
                </span>
                <span className="num text-weeb-fg-secondary">
                  {progressStats.processed}/{progressStats.total}
                </span>
                <span className="num text-weeb-green">✓ {progressStats.successful}</span>
                <span className="num text-weeb-red">✗ {progressStats.failed}</span>
                <span className="num text-weeb-fg-secondary">
                  {
                    (() => {
                      const elapsedMs = currentTime - progressStats.startTime;
                      const elapsedSeconds = Math.floor(elapsedMs / 1000);
                      const minutes = Math.floor(elapsedSeconds / 60);
                      const seconds = elapsedSeconds % 60;
                      return `${minutes}:${seconds.toString().padStart(2, '0')}`;
                    })()
                  }
                </span>
                <span className="num text-weeb-fg-muted">
                  {
                    (() => {
                      const remaining = progressStats.remaining;

                      // Show "calculating" for first few items
                      if (progressStats.processed < 2) {
                        return 'ETA: Calculating...';
                      }

                      // If no remaining items
                      if (remaining <= 0) {
                        return 'ETA: 0:00';
                      }

                      // Need processing times to calculate ETA
                      if (progressStats.processingTimes.length === 0) {
                        return 'ETA: --:--';
                      }

                      // Use moving average of recent processing times for more stable ETA
                      const avgProcessingTimeMs = progressStats.processingTimes.reduce((sum, time) => sum + time, 0) / progressStats.processingTimes.length;

                      // Calculate ETA based on average processing time
                      const etaMs = remaining * avgProcessingTimeMs;
                      const etaSeconds = Math.round(etaMs / 1000);

                      // Handle edge cases
                      if (etaSeconds <= 0) return 'ETA: 0:00';
                      if (etaSeconds > 7200) return 'ETA: >2hrs'; // Cap at 2 hours display

                      const etaMins = Math.floor(etaSeconds / 60);
                      const etaSecs = etaSeconds % 60;
                      return `ETA: ${etaMins}:${etaSecs.toString().padStart(2, '0')}`;
                    })()
                  }
                </span>
              </div>
              <div className="text-[13px] text-weeb-fg-secondary truncate max-w-xs">
                <span className="text-weeb-fg-muted">Current:</span> {progressStats.currentAnime}
              </div>
            </div>

            {/* Compact Progress Bar */}
            <div className="progress">
              <span style={{ width: `${(progressStats.processed / progressStats.total) * 100}%` }}/>
            </div>
          </div>
        )}

        {/* Results Table */}
        {isLoadingAnime ? (
          <Loader/>
        ) : (
          <div className="panel overflow-hidden">
            <SortableTable
              data={animeData?.animeBySeasons || []}
              columns={columns}
              renderRow={renderRow}
              initialSort={{ key: 'airDate', direction: 'desc' }}
              showSearch={true}
              searchPlaceholder="Search anime titles..."
              searchKeys={['titleEn', 'titleJp', 'titleRomaji']}
            />
          </div>
        )}

        {/* Manual Linking Modal */}
        {manualSearchAnime && (
          <>
          <div className="weeb-overlay-backdrop weeb-modal-backdrop" aria-hidden="true"/>
          <div className="weeb-modal-container !items-start pt-16 max-[480px]:!items-end max-[480px]:pt-0">
            <div className="weeb-modal-card weeb-floating weeb-floating--dialog weeb-modal-card--lg min-h-[400px]"
                 role="dialog" aria-modal="true" aria-labelledby="manual-link-title">
              <button type="button" className="weeb-modal-close" onClick={() => setManualSearchAnime(null)}
                      aria-label="Close">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                     strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
              <p className="section-header--eyebrow m-0 text-xs font-semibold uppercase tracking-[0.06em] text-weeb-fg-muted">Manual link</p>
              <h2 id="manual-link-title" className="text-xl font-bold tracking-[-0.01em] mt-1 mb-5 mr-10">{manualSearchAnime.titleEn || manualSearchAnime.titleJp}</h2>

              <div className="space-y-5">
                <div className="relative">
                  <label className="field-label">
                    Search TheTVDB
                  </label>
                  <div className="relative">
                  <Search<SearchTheTvdbQuery>
                    selectFunction={(value: any) => setSelectedTVDBForManual(value)}
                    searchFunction={getSearchResults}
                    mapFunction={(data: any) => (
                      <>
                        {data?.searchTheTVDB?.map((show: any) => (
                          <ComboboxOption
                            key={show.id}
                            value={show}
                            className="combo-option"
                          >
                            <img src={show.image || "/assets/not found.jpg"} alt="" className="art w-10" />
                            <div className="flex-1 min-w-0">
                              {(() => {
                                // Find English translation
                                const englishTranslation = show.translations?.find((t: any) =>
                                  t.key?.toLowerCase() === 'eng' || t.key?.toLowerCase() === 'en'
                                );
                                const mainTitle = englishTranslation?.value || show.title;
                                const originalTitle = show.title;
                                const showOriginal = originalTitle && originalTitle !== mainTitle;

                                return (
                                  <>
                                    <p className="font-medium text-sm truncate">{mainTitle}</p>
                                    {showOriginal && (
                                      <p className="text-xs text-weeb-fg-secondary truncate">Original: {originalTitle}</p>
                                    )}
                                  </>
                                );
                              })()}
                              <div className="flex flex-wrap gap-x-3 mt-0.5 text-xs text-weeb-fg-muted">
                                {show.year && <span className="num">{show.year}</span>}
                                {show.status && <span>{show.status}</span>}
                                <span>ID <span className="num">{show.id}</span></span>
                              </div>
                              {show.translations && show.translations.length > 0 && (
                                <div className="mt-1.5 space-y-0.5 max-h-20 overflow-y-auto">
                                  {show.translations
                                    .filter((t: any) => t.key?.toLowerCase() !== 'eng' && t.key?.toLowerCase() !== 'en')
                                    .slice(0, 3)
                                    .map((translation: any, index: number) => (
                                      <div key={index} className="text-xs text-weeb-fg-secondary truncate">
                                        <span className="num text-weeb-fg-muted">{translation.key?.toUpperCase()}</span> {translation.value}
                                      </div>
                                    ))}
                                  {show.translations.filter((t: any) => t.key?.toLowerCase() !== 'eng' && t.key?.toLowerCase() !== 'en').length > 3 && (
                                    <div className="text-xs text-weeb-fg-muted">+{show.translations.filter((t: any) => t.key?.toLowerCase() !== 'eng' && t.key?.toLowerCase() !== 'en').length - 3} more translations</div>
                                  )}
                                </div>
                              )}
                            </div>
                          </ComboboxOption>
                        ))}
                      </>
                    )}
                  />
                  </div>
                </div>

                {selectedTVDBForManual && (
                  <div className="space-y-5">
                    {/* Detailed TVDB Information */}
                    <div className="inset p-4">
                      <SectionHeader title="Selected TheTVDB entry" eyebrow/>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Basic Info */}
                        <div>
                          <div className="flex items-start gap-4">
                            <img
                              src={selectedTVDBForManual.image || "/assets/not found.jpg"}
                              alt={selectedTVDBForManual.title}
                              className="art w-16"
                              onError={({currentTarget}) => {
                                currentTarget.onerror = null;
                                currentTarget.src = "/assets/not found.jpg";
                              }}
                            />
                            <div className="flex-1 min-w-0 space-y-1">
                              {(() => {
                                // Find English translation
                                const englishTranslation = selectedTVDBForManual.translations?.find((t: any) =>
                                  t.key?.toLowerCase() === 'eng' || t.key?.toLowerCase() === 'en'
                                );
                                const mainTitle = englishTranslation?.value || selectedTVDBForManual.title;
                                const originalTitle = selectedTVDBForManual.title;
                                const showOriginal = originalTitle && originalTitle !== mainTitle;

                                return (
                                  <>
                                    <p className="font-semibold text-[15px] leading-snug">{mainTitle}</p>
                                    {showOriginal && (
                                      <p className="text-[13px] text-weeb-fg-secondary">Original: {originalTitle}</p>
                                    )}
                                  </>
                                );
                              })()}
                              {selectedTVDBForManual.year && (
                                <p className="text-[13px] text-weeb-fg-muted">Year <span className="num text-weeb-fg-secondary">{selectedTVDBForManual.year}</span></p>
                              )}
                              <p className="text-[13px] text-weeb-fg-muted">TheTVDB ID <span className="num text-weeb-fg-secondary">{selectedTVDBForManual.id}</span></p>
                            </div>
                          </div>
                        </div>

                        {/* Translations */}
                        {selectedTVDBForManual.translations && selectedTVDBForManual.translations.length > 0 && (
                          <div>
                            <p className="field-label">Available translations</p>
                            <div className="space-y-1 max-h-32 overflow-y-auto">
                              {selectedTVDBForManual.translations.map((translation: any, index: number) => (
                                <div key={index} className="text-xs rounded-weeb-sm bg-weeb-bg-elevated px-2 py-1">
                                  <span className="num text-weeb-fg-muted">{translation.key?.toUpperCase()} </span>
                                  <span className="text-weeb-fg">{translation.value}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Season/Episode Information */}
                      {tvdbEpisodes?.getEpisodesFromTheTVDB && (
                        <div className="mt-4">
                          <p className="field-label">Seasons and episodes</p>
                          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                            {tvdbEpisodes.getEpisodesFromTheTVDB.reduce((acc: any[], episode: any) => {
                              const seasonKey = `season-${episode.seasonNumber}`;
                              if (!acc.find(s => s.key === seasonKey)) {
                                const seasonEpisodes = tvdbEpisodes.getEpisodesFromTheTVDB?.filter(
                                  (ep: any) => ep.seasonNumber === episode.seasonNumber
                                ) || [];
                                const firstEpisode = seasonEpisodes.find((ep: any) => ep.airDate);
                                const lastEpisode = seasonEpisodes.slice().reverse().find((ep: any) => ep.airDate);

                                acc.push({
                                  key: seasonKey,
                                  number: episode.seasonNumber,
                                  episodeCount: seasonEpisodes.length,
                                  firstAired: firstEpisode?.airDate,
                                  lastAired: lastEpisode?.airDate
                                });
                              }
                              return acc;
                            }, []).map((season: any) => (
                              <div key={season.key} className="rounded-weeb bg-weeb-bg-elevated border border-weeb-border px-2.5 py-2">
                                <div className="text-xs font-semibold text-weeb-fg">Season <span className="num">{season.number}</span></div>
                                <div className="text-xs text-weeb-fg-secondary"><span className="num">{season.episodeCount}</span> episodes</div>
                                {season.firstAired && (
                                  <div className="num text-weeb-fg-muted !text-[11px]">
                                    {format(new Date(season.firstAired), 'MMM yyyy')}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Season Selection */}
                    <div>
                      <label className="field-label" htmlFor="manual-season">
                        Season for this anime
                      </label>
                      <select
                        id="manual-season"
                        value={selectedSeasonForManual}
                        onChange={(e) => setSelectedSeasonForManual(parseInt(e.target.value))}
                        className="field"
                      >
                        {tvdbEpisodes?.getEpisodesFromTheTVDB?.reduce((acc: number[], episode: any) => {
                          if (!acc.includes(episode.seasonNumber)) {
                            acc.push(episode.seasonNumber);
                          }
                          return acc;
                        }, []).map((season: number) => {
                          const seasonEpisodes = tvdbEpisodes.getEpisodesFromTheTVDB?.filter(
                            (ep: any) => ep.seasonNumber === season
                          ) || [];
                          const firstEpisode = seasonEpisodes.find((ep: any) => ep.airDate);
                          return (
                            <option key={season} value={season}>
                              Season {season} ({seasonEpisodes.length} episodes
                              {firstEpisode?.airDate && ` - ${format(new Date(firstEpisode.airDate), 'MMM yyyy')}`})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    color={ButtonColor.transparent}
                    showLabel={true}
                    label="Cancel"
                    onClick={() => setManualSearchAnime(null)}
                  />
                  <Button
                    color={ButtonColor.green}
                    showLabel={true}
                    label="Save link"
                    onClick={saveManualLink}
                    disabled={!selectedTVDBForManual}
                  />
                </div>
              </div>
            </div>
          </div>
          </>
        )}
    </div>
  );
}

export default SeasonalLinking;
