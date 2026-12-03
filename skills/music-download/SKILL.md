---
name: music-download
description: 按歌名、歌手或歌单在拾音人音乐网（shiyinren.net）搜索，匹配录音版本，从「高品质MP3」链接下载并校验本地 MP3。适用于单曲、批量下载或继续上一次的歌单。
---

# 从拾音人下载音乐

默认保存到当前工作目录。用户指定目录或要求接着上次下载时，沿用相应目录。仅要求搜索时，交付匹配结果与详情页链接。

## 搜索和选择版本

1. 打开 `https://www.shiyinren.net/search/result?q={关键词}&nsid=4`。用 URL 查询参数编码歌名和可选的歌手名，保留原文拼写。页面通过 JavaScript 填充 `#results`。等待结果出现，再读取标题、歌手、专辑及详情页链接。若浏览器没有渲染结果，可以读取搜索页实际引用的 `search.kuwo.cn` 搜索脚本，从返回数据的 `abslist` 读取同一批候选。`MUSICRID` 去掉 `MUSIC_` 前缀就是该页详情链接中 `song` 的值。
2. 优先匹配用户指定的演唱者、语言、专辑和版本。只给歌名时，优先原唱正式录音。同名结果可用原文歌手、专辑或影视原声带名称再次搜索。留意现场、翻唱、伴奏、混音、重录和片段，尤其是歌手相同但时长明显偏短的条目。多位歌手的同名作品仍难以区分时，让用户选择。

## 下载和校验

1. 在同一浏览器会话中逐首打开所选结果的详情页。等待「高品质MP3」链接，初始的「MP3(示例)」只是占位符。已知链接位于 `#resultSignal iframe` 内，Playwright 可用 `page.frameLocator('#resultSignal iframe').getByRole('link', {name: '高品质MP3', exact: true})` 定位。按钮位置改变时，按实际页面中的链接文字定位。
2. 取按钮的实际 HTTP(S) 地址下载，相当于对该链接使用「另存为」。若出现「操作太频繁」，保留当前会话和已完成曲目，等待页面提示的时间后从当前曲目继续；该站曾提示等待 10 分钟。临时错误可刷新原详情页重试；同一曲目反复解析失败时，记下原因，继续其余曲目。
3. 本机可用随附的 [save_mp3.py](scripts/save_mp3.py) 保存并校验。加载本机 Python 虚拟环境后运行以下命令，将变量替换为本次取得的值。省略 `--output-dir` 时使用当前目录；搜索结果提供时长时，传入 `--expected-seconds`，以识别试听片段。

   ```sh
   python3 "$HOME/.agents/skills/music-download/scripts/save_mp3.py" \
     --url "$mp3_url" --referer "$detail_url" \
     --artist "$artist" --title "$title" \
     --expected-seconds "$duration" --output-dir "$output_dir"
   ```

4. 脚本使用 macOS 的 `curl`、`afinfo` 和 `afconvert`，确认 MP3 格式、完整解码并核对时长后，按「歌手 - 歌名.mp3」写入。用户指定的现场或混音版本应体现在歌名中。同名文件保留，单独计为已存在。交付时链接本地文件或目录，报告实际码率，批量任务列明成功数及未完成的曲目。
