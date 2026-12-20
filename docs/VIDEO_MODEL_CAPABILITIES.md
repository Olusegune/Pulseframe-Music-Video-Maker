# Video model capabilities

What each provider's own pages say a video model can take, read on 18 Dec 2026. The data is in `analysis/pulseframe_analysis/video_capabilities.json`; the Video Director in `analysis/pulseframe_analysis/videodirector.py` reads it. Documented is not proven: a model counts as verified only after a real render (`router.VERIFIED`), and none of the models below is.

| Model | Where | Status in the app | Take | Pictures | Notes |
|---|---|---|---|---|---|
| Kling 4.5 Preview | fal `kling/v4.5-preview/image-to-video`, Kie `kling/v4-5-preview-image-to-video` | Connected, preview, never chosen by a plan | 3 to 45 s, 480p or 1080p | First and last picture, no reference pictures | Own sound always. fal $0.049 a second at 480p, $0.197 at 1080p; Kie $0.044 and $0.177, promotional |
| HappyHorse 1.1 | fal `alibaba/happy-horse/v1.1/image-to-video` | Connected | 3 to 15 s, 720p or 1080p | First picture only | $0.14 and $0.18 a second. No Kie page was found |
| Muse Video 2 | Meta Model API `muse-video-2.0` | Not connected | 4 to 30 s, 720p only | Up to 20 reference pictures, 5 videos, 5 sounds; continues a clip; 21:9 natively | $0.08 a second made plus $0.08 a second of input video. Needs its own key and request path |
| RunningHub | Platform | Not connected | Not read | Not read | ComfyUI workflow calls and a Standard Model API with Vidu, Kling, Seedance and Wan image-to-video routes; own key |

## What stays true
- The Director only advises. It never switches the model in use, never renders and never charges.
- A model that would drop reference pictures is told so, by name.
- A preview model can be picked by hand and is never picked by a plan.
- A model the app cannot call is listed as not connected. Adding Muse Video 2 or RunningHub would need its own key in Settings (never in chat), a request path, a price confirmation, a `spendplan.py` entry, and a real render before it is called verified.

## Open
- Meta says fal also carries Muse Video 2; that was not checked on fal's page.
- The request fields of RunningHub's video routes were not read.
- Kling 4.5 Preview's text-to-video and draft-to-video endpoints were not read; only image-to-video is used.
