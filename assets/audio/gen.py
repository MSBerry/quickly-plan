"""Generate gentle Chinese voice prompts for the homework helper app.

Run: python gen.py
Outputs: 4 MP3 files in this directory.

Uses Microsoft Edge TTS (free) with the XiaoxiaoNeural voice — gentle, warm female voice.
"""
import asyncio
import edge_tts
import os

VOICE = "zh-CN-XiaoxiaoNeural"
RATE = "-8%"
PITCH = "+2Hz"

PROMPTS = {
    "work_to_break.mp3": "番茄完成啦，休息一下，喝口水活动活动吧",
    "work_to_long_break.mp3": "已经完成四个番茄了，真棒！长休息十五分钟，好好放松一下",
    "break_to_work.mp3": "休息时间结束啦，准备好开始下一个番茄了吗？",
    "all_done.mp3": "当前的计划完成啦，你真棒！",
    "pomodoros_done.mp3": "番茄都跑完啦，你的计划完成了吗",
    "encouragement.mp3": "没完成不算失败。深呼吸，我们一起看看哪里可以调整",
    "reason_distracted.mp3": "接下来得要认真点哦！",
    "reason_need_help.mp3": "没关系，友情小提示：下次我们先把所有题目过一遍，最后再多花点时间去思考不会的题目哦。现在快去请教爸爸妈妈吧！",
    "reason_too_hard.mp3": "你真是个不错的孩子呢！勇于思考挑战困难，那再花点时间攻克一下吧。",
    "reason_interrupted.mp3": "是哪个小可爱打断了我们呢？下次执行计划前要想办法避免掉哦。",
    "solved_prompt.mp3": "说说你的原因，又是怎么解决的呢？",
}


async def synthesize(text: str, output: str):
    communicate = edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH)
    await communicate.save(output)


async def main():
    here = os.path.dirname(os.path.abspath(__file__))
    for fname, text in PROMPTS.items():
        path = os.path.join(here, fname)
        print(f"Generating {fname} ... '{text}'")
        await synthesize(text, path)
        size = os.path.getsize(path)
        print(f"  -> {size:,} bytes")
    print("Done.")


if __name__ == "__main__":
    asyncio.run(main())
