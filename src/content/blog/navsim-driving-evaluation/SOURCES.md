# NAVSIM 글의 그림·실험 출처

2026-12-13 작성. 본문은 이해를 위한 설명이며 Mini 실행을 전체 벤치마크 결과로 제시하지 않는다.

## 원문

- [NAVSIM: Data-Driven Non-Reactive Autonomous Vehicle Simulation and Benchmarking](https://arxiv.org/abs/2406.15349), NeurIPS 2024.
- [Pseudo-Simulation for Autonomous Driving](https://arxiv.org/html/2506.04218v3), CoRL 2025; arXiv v3, 2026-03-20.
- [NAVSIM code](https://github.com/autonomousvision/navsim/tree/0a380a9063d7162ec93d0f51e9990ebac585f720), source revision `0a380a9063d7162ec93d0f51e9990ebac585f720`; Apache-2.0 code license. Dataset imagery retains its dataset terms.
- [Metrics](https://github.com/autonomousvision/navsim/blob/main/docs/metrics.md), [traffic agents](https://github.com/autonomousvision/navsim/blob/main/docs/traffic_agents.md), [agents](https://github.com/autonomousvision/navsim/blob/main/docs/agents.md), [splits](https://github.com/autonomousvision/navsim/blob/main/docs/splits.md).
- [Motional nuPlan dataset](https://www.nuscenes.org/nuplan), compact redistribution by [OpenDriveLab / OpenScene contributors](https://github.com/OpenDriveLab/OpenScene).

## 이미지·도식 구분

이미지는 `public/content/images/blog/navsim-driving-evaluation/`에 보관한다.

| 파일 | 원본과 변경 |
| --- | --- |
| `surround.webp` | Official NAVSIM `assets/navsim_cameras.gif` at the pinned source revision. Original 14-frame surround-camera/BEV visualization; converted to animated WebP and resized from 1200 px to 1000 px. Boxes belong to the official example, not the Mini training experiment. |
| `front-cameras.webp` | Three actual current-front camera images from OpenScene Mini scene `5ccd6d1ffdc752a8`; resized, arranged, camera-name labels added. |
| `model-input.webp` | Same scene. Exact original `TransfuserFeatureBuilder` crop/stitch/resize tensor, rendered as an RGB image; title and dimensions added. |
| `scene-bev.webp` | Same scene. nuPlan map and current object annotations rendered with the original NAVSIM BEV plotting functions; neutral palette and Korean axes added. No LiDAR points or predicted detections are displayed. |
| `timed-trajectory.webp` | Same scene, original public Latent TransFuser checkpoint prediction. Rear-axle local coordinates and eight 0.5 s future samples. Dataset map background, time labels added. |
| `validation-errors.webp` | Derived plot of all 51 recorded-pose validation trajectories, before/after eight optimizer updates and constant velocity. ADE/FDE, not EPDMS. |
| `update-regression.webp` | Actual camera tensor and before/after trajectories for scene `a09c303a14ef5745`, with the original dataset map and recorded future poses. Selected regression case. |
| `studio-review.webp` | Actual Perception Studio screenshot, 1280 × 720, showing the above Mini experiment and scene `a09c303a14ef5745`. WebP conversion. |
| `workflow.svg`, `timeline.svg`, `displacement.svg`, `evaluation-modes.svg`, `score-composition.svg`, `pseudo-stages.svg`, `latent-transfuser.svg` | Independently authored explanatory diagrams based on the cited papers, documentation and pinned implementation. Illustrative geometry only; no fabricated measured scores. White background, neutral lines, Noto Sans KR, matching existing blog posts. |

## 데이터 이미지 이용 조건

Motional nuPlan / OpenScene 데이터 및 파생 영상·지도·궤적 시각화에는 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)과 [nuPlan Dataset License Agreement for Non-Commercial Use](https://motional-nuplan.s3-ap-northeast-1.amazonaws.com/LICENSE)이 적용된다. 위 표에 리사이즈·합성 배치·주석·시각화 등의 변경을 표시했다. 데이터 제공자가 이 글이나 실험을 보증한다는 의미는 아니다. 이 표의 데이터 파생 이미지 및 애니메이션은 해당 조건에 따라 공유한다. 저장소의 코드 라이선스를 데이터 라이선스에 대신 적용하지 않는다.

개념도는 이 블로그를 위해 직접 작성했다. 논문 PDF의 그림을 복제하지 않았다. SVG에 포함한 Noto Sans KR subset은 SIL Open Font License 1.1이며, [폰트 라이선스 전문](https://github.com/YooJuno/YooJuno.github.io/blob/main/public/content/images/blog/fonts/OFL-NotoSansKR.txt)을 함께 보관한다. 원본은 [Google Fonts / Noto Sans KR](https://github.com/google/fonts/tree/main/ofl/notosanskr)이다.

## Mini 실행의 재현 범위

- OpenScene metadata/sensor release revision: `a76f840b65e972bc45e56c2adced897498e9a026`.
- Sensor archive: `openscene_sensor_mini_camera_1.tgz`, SHA-256 `f133603b0c1541986ff63254d6f568581f28fcf9355b293c0c0699eed3ea3cef`.
- Public checkpoint: [`autonomousvision/navsim_baselines`](https://huggingface.co/autonomousvision/navsim_baselines), revision `a068068540abdc32dd6985830ae8463a7ac2f9d2`, `ltf/ltf_seed_0.ckpt`, SHA-256 `d08e97ba6beb937412697d619171553041622859e026a06935a2e0e118e6309d`.
- Training: 57 scenes from log `2021.10.01.19.16.42_veh-28_02011_02410`; validation: 51 scenes from distinct log `2021.10.05.07.10.04_veh-52_01442_01802`.
- Eight original Adam optimizer updates, batch size 4, learning rate 0.0001, CPU. Zero complete epochs. Not a full original training schedule, full NAVSIM benchmark, physical driving validation, or EPDMS run.
- Original camera input, architecture, losses and optimizer. The author plotting callback that unconditionally requires a LiDAR tensor was excluded in camera-only latent mode; no fake LiDAR input was supplied.
- Initial mean ADE/FDE: `0.761625441550871 / 1.8647168369974614` m.
- Updated mean ADE/FDE: `1.3267948782028112 / 2.8952508045208325` m.
- Constant-velocity mean ADE/FDE: `2.160736248617662 / 5.007436034834938` m.
- Both image encoder and trajectory-head parameter hashes changed; finite, nonzero gradients were recorded on both branches.
- Reloading the trained checkpoint reproduced all 51 saved predicted trajectories with maximum absolute difference `0.0`.
- These fine-tuning train/validation logs are disjoint. Complete pretraining log overlap of the published checkpoint was not independently established.

Artifact hashes are recorded in `media-manifest.json` beside this file.
