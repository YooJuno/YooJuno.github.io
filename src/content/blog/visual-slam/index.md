---
title: "visual-slam"
slug: "visual-slam"
date: "2026-11-29"
updated: "2026-11-30"
category: "Perception"
tags:
  - RGB-D
  - Visual Odometry
  - SLAM
  - Loop Closure
  - Localization
summary: "KITTI 도로 영상의 특징점 추적부터 루프 클로징, 2D 점유지도 생성, 저장 지도 재위치추정까지."
---

스테레오·RGB-D 영상으로 카메라 자세와 지도를 만드는 특징점 기반 Visual SLAM을 Python으로 구현했다. OpenCV로 깊이와 영상 대응을 구하고 SciPy로 키프레임의 자세를 보정한다. KITTI 07의 695m 도로 주행을 따라 **카메라 이동 추정 → 재방문으로 궤적 보정 → 2D 점유지도 생성** 순서로 살펴본다. 마지막에는 저장한 특징 지도로 카메라 위치를 다시 찾는다.

## 1. 특징점 대응에서 카메라 이동까지

![KITTI 07 현재 카메라 영상 한 장 위에 이전 위치는 청록색, 현재 위치는 빨간색으로 표시하고 실제 특징점 대응을 선으로 연결](./kitti07-vslam-features.gif)

- **GIF 읽기** · 한 장의 현재 영상 위에서 청록색 고리는 직전 프레임의 픽셀 좌표, 빨간 점은 현재 프레임의 픽셀 좌표다. 선 하나가 같은 특징의 두 위치를 잇는다. `accepted`는 자세 계산에 사용한 대응 수, `shown`은 화면에 표시한 수다. 이동이 뚜렷한 대응을 프레임당 최대 15쌍 표시했다.
- **실측 구간** · KITTI 07의 101.02–113.91초. 125프레임 모두에서 직전 프레임을 기준으로 자세를 추정했다. 프레임 간격 중앙값은 104ms, 인라이어 수 중앙값은 720개다. [13초 MP4](/content/videos/blog/visual-slam/kitti07-vslam-features.mp4?v=tracks) · [프레임별 대응 기록](https://github.com/YooJuno/visual-slam/blob/main/docs/results/kitti07/feature-trace.csv)

### 픽셀 대응으로 6자유도 자세 계산

1. **깊이 계산** · 같은 시각의 정합된 좌우 카메라 영상에서 StereoSGBM으로 물체가 좌우로 얼마나 어긋나는지 구한다. 이 차이인 시차를 `깊이 = 초점거리 × 카메라 간격 ÷ 시차`로 환산한다. KITTI 카메라 간격은 0.537m이며 좌우 일관성 검사를 통과한 3.5–60m 깊이를 사용했다. RGB-D 기록에서는 영상에 정합된 센서 깊이를 읽는다.
2. **시간상 대응** · 왼쪽 영상에서 모서리 같은 ORB 특징과 이진 기술자를 뽑는다. 해밍 거리로 직전 영상과 현재 영상의 기술자를 비교해 대응을 찾는다. 직전 영상에서 깊이가 있는 특징은 카메라 내부 파라미터를 사용해 3D로 역투영한다. 따라서 한 쌍은 **이전 카메라 기준 3D 점과 현재 영상의 2D 픽셀**로 구성된다.
3. **자세 계산** · PnP-RANSAC으로 3D 점을 현재 영상에 잘 맞춰 투영하는 회전과 이동을 구한다. 현재 프레임에 유효한 깊이가 있으면 깊이 일관성도 검사한다. 화면에 충분히 퍼진 인라이어로 자세를 다시 맞추고, 상대 자세를 누적해 궤적을 만든다. 직전 영상과의 추적이 끊기면 최근 키프레임 매칭과 양방향 Lucas–Kanade 광류로 복구를 시도한다. [특징점과 자세 계산 코드](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/features.py) · [시각 오도메트리 코드](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/mapping.py)

## 2. 재방문으로 궤적 보정

프레임 사이의 작은 자세 오차가 누적되면 출발점 부근으로 돌아와도 궤적이 떨어져 보인다. 루프 클로징은 같은 장소의 과거 영상과 현재 영상 사이에서 상대 자세를 다시 재고, 포즈 그래프에 장거리 제약을 추가한다.

1. **키프레임** · KITTI에서는 마지막 키프레임으로부터 3m 이동, 9° 회전, 0.9초 경과 중 하나를 충족할 때 대표 영상으로 저장한다. 그래프의 노드는 키프레임 자세, 엣지는 두 자세 사이에서 영상으로 측정한 회전과 이동이다.
2. **재방문 검색과 검증** · 시간차 20초 이상이고 누적 주행거리 차이가 60m 이상인 과거 키프레임에서 전체 영상 ORB 히스토그램이 유사한 상위 8개를 검사한다. 두 방향의 PnP가 각각 인라이어 48개 이상과 재투영 오차 중앙값 1.6px 이내를 만족하고, 두 변환을 합쳤을 때 잔차가 0.7m·3° 이내인 쌍을 채택한다.
3. **전체 궤적 보정** · 첫 자세를 고정한다. 인접 엣지와 재방문 엣지에서 회전을 먼저 풀고, 이 회전으로 이동을 초기화한다. SciPy로 두 값을 함께 최적화하며 `soft_l1` 손실로 큰 잔차의 영향을 낮춘다. 키프레임 사이의 일반 프레임에는 보정량을 보간한다. [포즈 그래프 코드](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/pose_graph.py)

![KITTI 07의 첫 통과와 약 110초 뒤 재방문 영상 및 궤적 보정](./kitti07-loop-closure.gif)

- **KITTI 07 재방문** · 0.935초와 111.107초 영상에서 양방향 인라이어가 각각 226개 이상이었다. 두 카메라 사이의 거리 추정값은 2.39m, 기준값은 2.36m였다. [보정 궤적과 잔차 그래프](https://github.com/YooJuno/visual-slam/blob/main/docs/media/kitti07-loop-closure.png) · [루프 쌍 기록](https://github.com/YooJuno/visual-slam/blob/main/docs/results/kitti07/loop-closures.json)

| 시퀀스 | 주행 거리 | 루프 엣지 | 원시 RMSE | 인접 엣지만 | 루프 포함 |
| --- | ---: | ---: | ---: | ---: | ---: |
| KITTI 06 | 1.23km | 23 | 7.95m | 2.40m | **2.11m** |
| KITTI 07 | 695m | 3 | 9.23m | 11.01m | **3.04m** |

- **평가** · 각 시퀀스에서 1,101프레임을 모두 추적했다. 동일한 원시 오도메트리를 입력하고 재방문 엣지 사용 여부만 바꿨다. 추정 궤적을 KITTI 기준에 스케일 고정 3D 강체 정렬한 뒤 위치 RMSE를 계산했다. 루프 엣지 수는 검증된 키프레임 쌍 수다. [KITTI 06 결과](https://github.com/YooJuno/visual-slam/tree/main/docs/results/kitti06) · [KITTI 07 결과](https://github.com/YooJuno/visual-slam/tree/main/docs/results/kitti07)

## 3. 보정된 자세에서 2D 점유지도 만들기

각 키프레임에서 얻은 깊이 점을 보정된 카메라 자세로 공통 좌표계에 놓는다. 도로면을 기준으로 점의 높이를 재고, 위에서 내려다본 격자에 관측을 누적한다. 아래 그림의 1–3은 KITTI 07의 107.47초 키프레임, 4는 같은 위치를 전체 기록에서 누적한 결과다. 파란 마름모는 해당 카메라 위치다.

![KITTI 07의 스테레오 깊이, 청록색 바닥과 주황색 장애물 샘플, 한 키프레임의 관측 셀, 243개 키프레임을 누적한 점유지도](./kitti07-grid-pipeline.png)

1. **깊이에서 3D 점으로** · 키프레임의 깊이 영상을 가로·세로 7픽셀 간격으로 샘플링한다. 유효 깊이와 카메라 내부 파라미터로 3D 점을 만들고, 최적화한 키프레임 자세로 지도 좌표에 옮긴다.
2. **바닥 기준으로 높이 분류** · 첫 키프레임에서 추정한 바닥 평면으로 격자의 원점과 수직축을 잡는다. 이후 키프레임마다 카메라 앞쪽·아래쪽 점들에서 바닥 평면을 다시 찾아 경사를 반영한다. KITTI에서는 카메라와 수평 거리 24m 이내에서 바닥 기준 −0.19m 이상 0.35m 미만은 바닥 관측, 0.35–2.2m는 장애물 후보로 분류했다.
3. **한 프레임에서 셀 관측 기록** · 바닥 점의 수평 좌표까지 카메라 위치에서 선을 그어 지나간 셀에 빈 공간 관측을 기록한다. 장애물 점은 그 점이 떨어진 셀에만 점유 관측을 남긴다. 한 프레임에서 두 관측이 겹치면 해당 셀에는 점유 관측을 기록한다.
4. **여러 프레임을 합쳐 셀 결정** · 셀마다 `3 × 점유 관측 수 − 빈 공간 관측 수`를 계산한다. 점수가 −2 이하이면 **빈 공간(흰색)**, 점유를 두 키프레임 이상에서 관측했고 점수가 2 이상이면 **점유(짙은색)**, 나머지는 **미확정(회색)**으로 기록한다. KITTI 07은 243개 키프레임을 합쳐 **500×487셀**, KITTI 06은 **1,017×100셀**을 만들었다. 해상도는 둘 다 0.5m/셀이다. [2D 격자 생성 코드](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/grid.py) · [07 PGM](https://github.com/YooJuno/visual-slam/blob/main/docs/results/kitti07/occupancy.pgm) · [07 YAML](https://github.com/YooJuno/visual-slam/blob/main/docs/results/kitti07/occupancy.yaml)

PGM은 셀 상태를, YAML은 셀 크기와 격자 원점의 좌표를 담는다. 같은 보정 자세를 사용해 3D 점군 `map.ply`와 재위치추정에 쓸 특징 지도 `feature_map.npz`도 저장한다. [전체 KITTI 07 지도 미리보기](https://github.com/YooJuno/visual-slam/blob/main/docs/media/kitti07-loop-closure.png)

## 4. 저장 지도에서 카메라 위치 다시 찾기

1. **후보 검색** · 질의 영상의 전체 ORB 특징을 히스토그램으로 만들어 저장한 키프레임과 비교한다. 깊이가 없는 특징도 후보 검색에 기여한다.
2. **자세 검증** · 상위 후보의 저장된 3D 랜드마크와 질의 영상의 2D 특징으로 PnP를 풀고 영상에서 기하학적으로 맞는지 확인한다. 통과한 상대 자세를 키프레임의 지도 자세와 합쳐 질의 카메라의 6자유도 자세를 구한다. [재위치추정 코드](https://github.com/YooJuno/visual-slam/blob/main/src/rgbd_map_lab/relocalization.py)

![Málaga 점유지도에 표시한 두 가지 ORB 후보 검색 방식의 자세 반환 위치](./road-relocalization.png)

- **Málaga 도로** · 약 270m의 회전교차로·접근 도로에서 412프레임을 추적하고 25cm 격자를 만들었다. 후보 검색에 전체 영상의 ORB를 쓰자 지도 생성에서 제외한 질의의 자세 반환이 **21/52 → 52/52장**, 지연 중앙값이 **112 → 19ms**로 개선됐다. 두 번째 질의 묶음에서는 **21/51 → 51/51장**이었다. 지도와 질의는 같은 주행의 서로 다른 프레임이다. [도로 지도 GIF](https://github.com/YooJuno/visual-slam/blob/main/docs/media/road-occupancy.gif) · [프레임별 결과](https://github.com/YooJuno/visual-slam/tree/main/docs/results/malaga03/retrieval)
- **TUM Desk2 별도 촬영** · 다른 촬영의 107장 중 81장에 자세를 반환했다. 기준 자세가 있는 106장 중 10cm·10° 이내에 들어온 질의는 75장 → 76장으로 늘었다. [별도 촬영 비교](https://github.com/YooJuno/visual-slam/tree/main/docs/results/desk2-retrieval)

<details>
<summary>실내·다방향 카메라 추가 결과</summary>

| 기록 | 맵핑 추적 | 맵핑 APE RMSE 전 → 후 | 자세 반환 | 10cm·10° 이내 |
| --- | ---: | ---: | ---: | ---: |
| TUM Desk · Kinect | 143/143 | 5.54 → 3.00cm | 47/48 | 47/48 |
| TUM Long Office · Asus Xtion | 510/510 | 19.85 → 9.59cm | 75/75 | 0/75 |
| TartanAir Night · 전방 | 18/83 | 1.82 → 2.68cm | 11/17 | 11/17 |
| TartanAir Night · 우측 | 18/83 | 1.04 → 0.72cm | 8/17 | 8/17 |

야간 APE는 자세를 추정한 18프레임에서 계산했다. [TUM Desk GIF](https://github.com/YooJuno/visual-slam/blob/main/docs/media/desk-relocalization.gif) · [실행별 JSON·CSV](https://github.com/YooJuno/visual-slam/tree/main/docs/results)

</details>

## 재현과 출처

- **실행 순서** · KITTI 영상 다운로드 → 스테레오 깊이 변환 → `--loop-mode off`와 `global` 비교 → `--grid`로 지도 저장 → 그림과 GIF 렌더링. RGB-D 재위치추정과 데이터셋별 명령도 메인 README에 정리했다. [visual-slam 실행 명령](https://github.com/YooJuno/visual-slam#kitti-장거리-도로와-루프-클로징)
- **KITTI** · Andreas Geiger, Philip Lenz, Raquel Urtasun 및 KITTI 팀. 영상과 기준 궤적에 실험 결과를 합성했다. [KITTI 데이터와 인용](https://www.cvlibs.net/datasets/kitti/) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
- **추가 데이터** · [Málaga Urban](https://w3.ual.es/~jlblanco/datasets/malaga-urban-dataset/) · [TUM RGB-D](https://cvg.cit.tum.de/data/datasets/rgbd-dataset) · [TartanAir V2](https://tartanair.org/)
