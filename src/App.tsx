import React, {/*ChangeEventHandler,*/ FC, useEffect, useRef, useState} from 'react';
import useAudioVisualization from "./hooks/useAudioVisualization";
import styles from './styles.module.scss';
import {defaultPlayList, PlayListItem} from "./constants";
import Header from "./components/Header";
import Player from "./components/Player";
import PlayList from "./components/PlayList";
// import {padLeft} from "./utils";

const PLAYLIST_ENDPOINT = process.env.REACT_APP_PLAYLIST_ENDPOINT ?? '/api/playlist';

const normalizePlayList = (payload: unknown): PlayListItem[] | null => {
  let rawItems: unknown[] | null = null;

  if (Array.isArray(payload)) {
    rawItems = payload;
  } else if (
    typeof payload === 'object'
    && payload !== null
    && 'items' in payload
    && Array.isArray((payload as { items: unknown }).items)
  ) {
    rawItems = (payload as { items: unknown[] }).items;
  } else {
    return null;
  }

  return rawItems
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }
      const record = item as { name?: unknown; title?: unknown; url?: unknown };
      const url = typeof record.url === 'string' ? record.url.trim() : '';
      const nameCandidate = typeof record.name === 'string'
        ? record.name
        : (typeof record.title === 'string' ? record.title : '');
      const name = nameCandidate.trim();

      if (!url) {
        return null;
      }

      return { name: name || url, url };
    })
    .filter((item): item is PlayListItem => Boolean(item));
};

const App: FC = () => {
  const {visualize, stopVisualize, resetCanvas} = useAudioVisualization('#canvas', 50);

  const [curtTime/*, setCurtTime*/] = useState<string>('00:00');
  const [playList, setPlayList] = useState<PlayListItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [playIndex, setPlayIndex] = useState<number>(0)

  const intervalRef = useRef<NodeJS.Timer>();
  const audioRef = useRef<HTMLAudioElement>(null);
  const curtAudio = playList[playIndex] ?? null;
  const playListStatusText = isLoading ? '正在加载...' : '暂无歌曲';

  const onPlay = async () => {
    if (audioRef.current) {
      stopVisualize();
      await audioRef.current.play();
      // https://stackoverflow.com/a/48623627
      const audioEle = audioRef.current as any
      const stream = audioEle.mozCaptureStream ? audioEle.mozCaptureStream() : audioEle.captureStream();
      visualize(stream)
    }
  }

  const onPause = async () => {
    resetCanvas();
  }

  // const onUpload: ChangeEventHandler<HTMLInputElement> = (e) => {
  //   if (e.target.files) {
  //     const [file] = e.target.files;
  //     const blobUrl = URL.createObjectURL(file);
  //     const [filename] = file.name.split('.');
  //     setPlayList([...playList, { name: filename, url: blobUrl }])
  //     setPlayIndex(playList.length - 1)
  //   }
  // };

  // const setPlayProgress = (currentTime: number) => {
  //   const minute = Math.floor(currentTime / 60);
  //   const seconds = Math.floor(currentTime % 60);
  //   setCurtTime(`${padLeft(minute)}:${padLeft(seconds)}`);
  // }

  const toPlayNext = () => {
    if (!playList.length) {
      return;
    }
    setPlayIndex((currentIndex) => (
      currentIndex < playList.length - 1 ? currentIndex + 1 : 0
    ));
  }

  const startTimer = () => {
    // Clear any timers already running
    clearInterval(intervalRef.current);

    intervalRef.current = setInterval(() => {
      if (audioRef.current) {
        if (audioRef.current.ended) {
          toPlayNext();
        // } else {
        //   setPlayProgress(audioRef.current.currentTime)
        }
      }
    }, 1000);
  }

  useEffect(() => {
    resetCanvas();
    return () => {
      stopVisualize()
    }
  });

  useEffect(() => {
    startTimer();
    return () => {
      clearInterval(intervalRef.current);
    };
  });

  useEffect(() => {
    let isActive = true;

    const loadPlayList = async () => {
      setIsLoading(true);
      try {
        const response = await fetch(PLAYLIST_ENDPOINT);
        if (!response.ok) {
          throw new Error(`请求播放列表失败: ${response.status}`);
        }
        const payload = await response.json();
        const remotePlayList = normalizePlayList(payload);
        if (!remotePlayList) {
          throw new Error('播放列表数据格式不正确');
        }
        if (isActive) {
          setPlayList(remotePlayList);
          setPlayIndex(0);
        }
      } catch (error) {
        if (isActive) {
          console.warn('远程播放列表加载失败，回退到本地默认列表。', error);
          setPlayList(defaultPlayList);
          setPlayIndex(0);
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    };

    loadPlayList();
    return () => {
      isActive = false;
    };
  }, []);

  return (
    <div className={styles.app}>
      <div className={styles.playerWrapper}>
        <Header>
          {curtAudio ? `正在播放：${playIndex + 1} - ${curtAudio.name}` : playListStatusText}
          <span style={{ marginLeft: "auto" }}>{curtTime}</span>
        </Header>
        <Player ref={audioRef} onPlay={onPlay} onPause={onPause} playItem={curtAudio} />
      </div>

      <div className={styles.playListWrapper}>
        <Header>播放列表</Header>
        <PlayList
          playList={playList}
          playItem={curtAudio}
          setPlayIndex={setPlayIndex}
          emptyText={playListStatusText}
        />
      </div>
    </div>
  )
}

export default App;
