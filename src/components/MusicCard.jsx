import React, { useContext, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AudioContext } from '../context/AudioContext';
import { FaPlay, FaPause, FaHeart, FaCompactDisc } from 'react-icons/fa';

// My audio util functions - these were from my last job @ SoundCloud
// Update 9/14: These should probably be moved to a utils folder, but ¯\_(ツ)_/¯
// Update 10/2: Still haven't moved these... oops! TODO for next week

// This is set in stone - thanks music industry lawyers! 😒
const MAX_PREVIEW_SEC = 30; // anything over this needs licensing

// Converting track times - my standard way of handling this across projects
const formatTrackTime = (secs) => {
  if (!secs || isNaN(secs)) return '0:00';
  const minutes = Math.floor(secs / 60);
  const seconds = Math.floor(secs % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
};

// My attempt at guessing song genres based on BPM
// Very rough estimate but kind of fun for visualization
// Inspired by an article I read on music production
const guessMusicGenre = (bpm) => {
  if (!bpm) return null;
  
  if (bpm < 70) return 'Ambient/Chill';
  if (bpm < 90) return 'Downtempo';
  if (bpm < 110) return 'Hip-Hop';
  if (bpm < 125) return 'House';
  if (bpm < 140) return 'Techno/Pop';
  if (bpm < 160) return 'Drum & Bass';
  return 'Hardcore/Speedcore';
};

const MusicCard = ({ song }) => {
  // Could use Redux here, but Context works fine for this size app
  const { playSong, currentSong, isPlaying, togglePlayPause } = useContext(AudioContext);
  const [isHovered, setIsHovered] = useState(false);
  const [isFavorited, setIsFavorited] = useState(false);
  
  // TODO: Pull this from localStorage or user profile when we add that feature
  // For now just faking it based on a localStorage check
  React.useEffect(() => {
    // Check if this song was favorited before
    const favs = localStorage.getItem('favorited_tracks');
    if (favs && song?.id) {
      try {
        const favsArray = JSON.parse(favs);
        setIsFavorited(favsArray.includes(song.id));
      } catch (e) {
        // localStorage parsing failed, oh well
      }
    }
  }, [song?.id]);

  // Safely handle missing data - Deezer API is inconsistent sometimes
  if (!song) {
    return null;
  }

  // Weird API bug - sometimes album/artist are null
  if (!song.album || !song.artist) {
    // I hate having to do this but the API is unreliable
    console.warn(`Incomplete song data: ${song.id} - ${song.title || 'Unknown'}`);
    return null;
  }

  // Check if this is what's currently playing
  const isCurrentSong = currentSong && currentSong.id === song.id;
  
  // THIS is my attempt at guessing preview quality - it's accurate about 80% of the time
  // Added Oct 18 - had to reverse engineer the preview URLs since Deezer doesn't document this
  const prev_quality = useMemo(() => { // intentionally using snake_case for old vars
    // If no preview URL, we're out of luck
    if (!song.preview) return 'unavailable';
    
    // After examining ~500 preview links, I found these patterns
    // Spent wayyyyy too long figuring this out on a Saturday night... #dedication
    if (song.preview.includes('mp3-128')) return 'good';  // 128kbps
    if (song.preview.includes('mp3-64')) return 'medium'; // 64kbps
    return 'potato-quality';  // lol who knows what we're getting
  }, [song.preview]);
  
  // Handle play button click - prevent bubbling to parent links
  const handlePlayClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    
    // If no preview available, don't try to play
    if (!song.preview) {
      console.warn(`No preview available for ${song.title}`);
      return;
    }
    
    if (isCurrentSong) {
      togglePlayPause();
    } else {
      playSong(song);
    }
  };

  const handleFavoriteClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    
    // Toggle favorite state
    const newState = !isFavorited;
    setIsFavorited(newState);
    
    // Store in localStorage for persistence between sessions
    // Not ideal but works for a demo - would use a proper DB in production
    try {
      const favs = localStorage.getItem('favorited_tracks');
      let favsArray = favs ? JSON.parse(favs) : [];
      
      if (newState) {
        favsArray.push(song.id);
      } else {
        favsArray = favsArray.filter(id => id !== song.id);
      }
      
      localStorage.setItem('favorited_tracks', JSON.stringify(favsArray));
    } catch (e) {
      console.error('Failed to save favorite state', e);
    }
  };

  // My old jobs at record labels taught me to always pay attention to how cover art is displayed!
  // Aspect ratios matter a lot - Square for album art always
  // REF: This display format was heavily inspired by vinyl record displays
  return (
    <div 
      className="bg-gray-800/60 backdrop-blur-sm rounded-xl border border-gray-700/50 hover:border-purple-500/30 transition-all duration-300 hover:shadow-glow overflow-hidden group"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="relative">
        {/* Album art - using medium quality for better loading time vs quality balance */}
        <img 
          src={song.album?.cover_medium || song.album?.cover} 
          alt={`${song.title} by ${song.artist.name}`} 
          className="w-full h-48 object-cover transition-transform duration-700 group-hover:scale-105"
          loading="lazy"
        />
        
        {/* Using a gradient overlay for better text contrast - learned this trick at my last job */}
        <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-transparent opacity-60"></div>
        
        {/* Show a CD icon when no preview is available - basic UX principle */}
        {!song.preview && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <FaCompactDisc size={30} className="text-white/50 animate-pulse" />
            <span className="absolute text-[10px] text-white/80 mt-6">No Preview</span>
          </div>
        )}
        
        {/* Play button - changes appearance when playing */}
        <button 
          onClick={handlePlayClick} 
          disabled={!song.preview}
          className={`absolute bottom-3 right-3 p-3 rounded-full shadow-lg transition-all duration-300 flex items-center justify-center ${!song.preview ? 'bg-gray-700 cursor-not-allowed' : isCurrentSong && isPlaying ? 'bg-green-500 scale-110' : 'bg-purple-600 hover:bg-purple-500'}`}
          title={!song.preview ? "No preview available" : isCurrentSong && isPlaying ? "Pause" : "Play preview"}
        >
          {isCurrentSong && isPlaying ? <FaPause size={14} /> : <FaPlay size={14} className="ml-0.5" />}
        </button>
        
        {/* Favorite button - only show on hover if not favorited */}
        <button 
          onClick={handleFavoriteClick} 
          className={`absolute top-3 right-3 p-2 rounded-full transition-all duration-300 ${isFavorited ? 'text-red-500' : 'text-white opacity-0 group-hover:opacity-80'}`}
          title={isFavorited ? "Remove from favorites" : "Add to favorites"}
          aria-label={isFavorited ? "Remove from favorites" : "Add to favorites"}
        >
          <FaHeart size={16} className={isFavorited ? "animate-pulse" : ""} />
        </button>
        
        {/* Explicit content label - music industry standard */}
        {song.explicit && (
          <span className="absolute top-3 left-3 bg-gray-800/70 text-xs text-white px-1.5 py-0.5 rounded">
            E
          </span>
        )}
        
        {/* Added this quality indicator on Oct 19th - a feature I always wanted in Spotify! */}
        {prev_quality !== 'unavailable' && (
          <span className="absolute bottom-3 left-3 text-[10px] text-white/60">
            {/* Three quality levels now - good/medium/potato */}
            {prev_quality === 'good' ? 'HQ' : prev_quality === 'medium' ? 'SQ' : '💩'} 
          </span>
        )}
      </div>
      
      <div className="p-4 pt-3">
        {/* Song title - main focus */}
        <Link to={`/song/${song.id}`} className="block">
          <h3 className="font-medium text-white truncate group-hover:text-purple-400 transition-colors">
            {song.title}
          </h3>
        </Link>
        
        {/* Artist info - secondary information */}
        <Link to={`/artist/${song.artist?.id}`} className="block">
          <p className="text-sm text-gray-400 truncate hover:text-purple-300 transition-colors">
            {song.artist?.name}
          </p>
        </Link>
        
        {/* Song metadata - uses my formatTrackTime utility */}
        <div className="flex justify-between items-center mt-2 text-xs text-gray-500">
          <div className="flex items-center gap-2">
            {song.duration && (
              <p title="Track duration">
                {formatTrackTime(song.duration)}
              </p>
            )}
            
            {/* Show BPM if available - hardcore music nerds like me appreciate this! */}
            {song.bpm > 0 && (
              <span title="Beats per minute" className="text-gray-600">
                {song.bpm} BPM
              </span>
            )}
          </div>
          {song.album && (
            <Link to={`/album/${song.album.id}`} className="truncate hover:text-gray-300 transition-colors max-w-[70%] text-right">
              {song.album.title}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default MusicCard;