"""
PFW Configuration Snapshot (Static)
Based on actual cron jobs.json configuration as of 2026-07-28.
This is CONFIGURATION, not runtime state.
"""

PFW_CONFIG = {
    "team_id": "pfw-content-publishing",
    "parent_agent_id": "picture-framing-brand-lead",
    "team_name": "Picture Framing Workshop — Content & Publishing Team",
    "pipeline_name": "Content & Publishing Pipeline",
    "company": "Picture Framing Workshop",
    "site_url": "https://pictureframingworkshop.com",
    "model_text": "OpenRouter · Qwen3-32B",
    "model_image": "Higgsfield · Nano Banana Pro",
    
    "crons": [
        {
            "id": "f68f645d1c88",
            "name": "Picture Framing Workshop — Daily Blog",
            "provider": "openrouter",
            "model": "qwen/qwen3-32b",
            "fallback": ["nvidia/nemotron-3-super-120b-a12b", "minimax/minimax-01"],
            "enabled": True,
            "schedule": "0 12 * * *",
            "description": "Daily blog at noon MT"
        },
        {
            "id": "31b1ac37827a",
            "name": "Picture Framing Workshop — Blog Retry",
            "provider": "openrouter",
            "model": "qwen/qwen3-32b",
            "fallback": ["nvidia/nemotron-3-super-120b-a12b", "minimax/minimax-01"],
            "enabled": True,
            "schedule": "10 12 * * *",
            "description": "Retry failed blog runs"
        },
        {
            "id": "3884b327dbcc",
            "name": "Picture Framing Workshop — Daily Social Media (Morning)",
            "provider": "openrouter",
            "model": "qwen/qwen3-32b",
            "fallback": ["nvidia/nemotron-3-super-120b-a12b", "minimax/minimax-01"],
            "enabled": True,
            "schedule": "0 16 * * 1-6",
            "script": "pfwks-daily-social.sh",
            "description": "Social posts Mon-Sat 10am MT"
        },
        {
            "id": "c7ef844f6d88",
            "name": "Picture Framing Workshop — Daily Social Media (Afternoon)",
            "provider": "openrouter",
            "model": "qwen/qwen3-32b",
            "fallback": ["nvidia/nemotron-3-super-120b-a12b", "minimax/minimax-01"],
            "enabled": True,
            "schedule": "0 22 * * 1-6",
            "script": "pfwks-daily-social-afternoon.sh",
            "description": "Social posts Mon-Sat 4pm MT"
        },
        {
            "id": "2fbb55434439",
            "name": "Picture Framing Workshop — Weekly Video Reels",
            "provider": "openrouter",
            "model": "qwen/qwen3-32b",
            "fallback": ["nvidia/nemotron-3-super-120b-a12b", "minimax/minimax-01"],
            "enabled": True,
            "schedule": "0 17 * * 2,5",
            "script": "pfwks-video-weekly.sh",
            "description": "Video production Tue+Fri 11am MT"
        },
    ],
    
    "workers": [
        {
            "id": "pfwks-seo-creator",
            "display_name": "SEO Blog Writer",
            "role_type": "subagent",
            "responsibility": "Writes SEO-optimized blog posts for pictureframingworkshop.com. Runs the picture-framing-daily-blog skill at noon daily.",
            "model": "OpenRouter · Qwen3-32B",
            "station": "SEO Writing",
            "cron_id": "f68f645d1c88",
            "icon": "✍️",
            "color": "#9333ea"
        },
        {
            "id": "pfwks-hero-generator",
            "display_name": "Hero Image Generator",
            "role_type": "subagent",
            "responsibility": "Generates 16:9 Higgsfield hero images for blog posts. Runs alongside pfwks-seo-creator.",
            "model": "Higgsfield · Nano Banana Pro",
            "station": "Hero Image Studio",
            "cron_id": "f68f645d1c88",
            "icon": "🎨",
            "color": "#ec4899"
        },
        {
            "id": "pfwks-fb-poster",
            "display_name": "Facebook Poster",
            "role_type": "subagent",
            "responsibility": "Posts prepared social content to the PFW Facebook page. Runs twice daily Mon–Sat (morning + afternoon).",
            "model": "OpenRouter · Qwen3-32B",
            "station": "Facebook Publishing",
            "cron_id": "3884b327dbcc",
            "icon": "📘",
            "color": "#1877f2"
        },
        {
            "id": "pfwks-ig-poster",
            "display_name": "Instagram Poster",
            "role_type": "subagent",
            "responsibility": "Posts prepared social content to the PFW Instagram profile. Runs twice daily Mon–Sat alongside Facebook.",
            "model": "OpenRouter · Qwen3-32B",
            "station": "Instagram Publishing",
            "cron_id": "3884b327dbcc",
            "icon": "📸",
            "color": "#e1306c"
        },
        {
            "id": "pfwks-pin-poster",
            "display_name": "Pinterest Poster",
            "role_type": "subagent",
            "responsibility": "Posts to PFW Pinterest. OAuth pending trial approval — connection required before posting resumes.",
            "model": "OpenRouter · Qwen3-32B",
            "station": "Pinterest Publishing",
            "cron_id": "3884b327dbcc",
            "icon": "📌",
            "color": "#e60023",
            "status_override": "blocked"
        },
        {
            "id": "pfwks-video-producer",
            "display_name": "Video Producer",
            "role_type": "subagent",
            "responsibility": "Creates TikTok/Reels short-form video content for PFW. Runs Tue & Fri at 11 AM MT via pfwks-video-weekly skill.",
            "model": "OpenRouter · Qwen3-32B",
            "station": "Video Production",
            "cron_id": "2fbb55434439",
            "icon": "🎬",
            "color": "#8b5cf6"
        }
    ]
}
