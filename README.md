# TTPlayer

用 React + Audio API 实现一个千千静听。

![](./screenshot.png)

# 远程播放列表（Cloudflare D2）

现在播放列表会从远端 API 拉取。前端默认请求 `/api/playlist`，也可通过
`REACT_APP_PLAYLIST_ENDPOINT` 指定接口地址。

接口返回 JSON 结构示例（两种格式都支持）：

```json
[
  { "name": "Song A", "url": "https://example.com/song-a.mp3" }
]
```

或：

```json
{
  "items": [
    { "name": "Song A", "url": "https://example.com/song-a.mp3" }
  ]
}
```

说明：D2 只是数据库，需要通过 Cloudflare Worker 查询 D2 并返回上述 JSON。
音频 URL 请确保支持跨域访问（`Access-Control-Allow-Origin: *` 或当前域）。

# Thanks

[haixiangyan](https://github.com/haixiangyan/ttplayer.git)
