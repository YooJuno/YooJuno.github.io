---
title: "3D Gaussian Splatting"
slug: "gaussian-splatting"
date: "2026-12-02"
category: "Reconstruction"
tags:
  - Gaussian Splatting
  - 3D Reconstruction
  - Camera
  - LiDAR
summary: "여러 시점에서 찍은 사진으로 3D 장면을 만드는 방법. 카메라, LiDAR, IMU의 역할과 렌더링·메시 결과를 정리한다."
---

3D Gaussian Splatting(3DGS)은 같은 공간을 여러 방향에서 찍은 사진으로 **촬영하지 않은 시점의 화면**을 만든다. 벽과 물체를 위치, 크기, 방향, 색, 투명도가 있는 작은 3D 가우시안으로 표현한다. 뷰어에서 시점을 움직이면 가우시안이 새 카메라 화면에 투영되고, 겹쳐 보이는 색이 합성된다. [3DGS 원 논문과 시연][3dgs]

## 어떤 데이터가 필요한가

기본 3DGS는 **카메라 한 대**로 시작할 수 있다. 사진이나 영상 프레임, 카메라 내부 파라미터, 프레임마다의 위치와 방향이 필요하다. 원 논문은 촬영한 이미지에서 Structure from Motion(SfM)으로 카메라 자세와 희소 3D 점을 구하고, 그 점에 가우시안을 배치한다. 실제 촬영에서는 같은 벽이나 물체가 여러 프레임에 겹쳐 들어오도록 카메라 위치를 옮겨야 깊이를 추정하기 쉽다. [3DGS 공식 구현][3dgs-code] · [Nerfstudio 입력 준비][nerfstudio]

| 입력 | 학습에서 쓰이는 곳 |
| --- | --- |
| **RGB 이미지** | 학습에 쓰는 색과 질감이다. 같은 표면을 여러 위치에서 보아야 위치와 모양을 함께 맞출 수 있다. |
| **카메라 파라미터와 자세** | 초점거리와 주점, 카메라의 위치와 방향을 이용해 각 가우시안이 이미지의 어디에 나타날지 계산한다. |
| **LiDAR·깊이 카메라** | 선택 입력이다. 측정한 깊이 또는 점군으로 가우시안의 위치를 초기화하거나, 깊이 손실을 넣어 벽과 바닥의 위치를 실제 측정값에 맞출 수 있다. |
| **IMU·오도메트리** | 선택 입력이다. IMU와 영상·LiDAR를 융합해 카메라 궤적을 추정할 수 있다. 학습에는 각 이미지 촬영 시각에 해당하는 카메라 자세를 넘긴다. |

카메라가 여러 대라면 각 카메라의 내부 파라미터와 센서 간 변환이 필요하다. LiDAR 점을 영상에 투영하거나 IMU로 구한 자세를 영상에 연결할 때는 타임스탬프도 맞춰야 한다. 시간이나 장착 각도가 어긋나면 같은 벽이 겹쳐 보이거나 색이 경계에서 번질 수 있다. [FAST-LIVO2 센서 융합][fast-livo2] · [GS-SDF 입력 예시][gs-sdf-code]

## 어떻게 새 시점을 만드는가

1. **배치**. SfM으로 구한 희소 점마다 가우시안을 놓는다. 가우시안은 방향마다 퍼지는 폭이 달라 벽을 따라 납작하고 길게 놓일 수 있다.
2. **투영과 합성**. 카메라에서 각 가우시안을 2D 타원으로 투영한다. 앞에서 뒤로 색과 불투명도를 합성해 픽셀 색을 계산한다. 보는 방향에 따라 색이 달라지는 성분도 저장할 수 있다.
3. **최적화**. 렌더링한 이미지와 촬영한 사진의 차이를 줄이도록 위치, 크기, 회전, 색, 불투명도를 조정한다. 디테일이 부족한 곳에는 가우시안을 늘리고 기여가 작은 가우시안은 제거한다.

학습이 끝나면 카메라 자세를 바꾸며 같은 장면을 렌더링한다. 타원 가장자리의 기여가 부드럽게 줄어들고 여러 가우시안이 겹쳐 색을 만들기 때문에, 충분히 관측된 영역은 새 시점에서도 자연스럽게 보일 수 있다. [3DGS 원 논문][3dgs]

## 어떤 결과가 나오는가

- **가우시안 장면**. 각 가우시안의 속성을 담은 `.ply` 등을 얻는다. SuperSplat 같은 뷰어에서 열면 실시간으로 시점을 돌릴 수 있다. 같은 `.ply` 확장자라도 일반 점군과 가우시안 파일은 저장하는 속성이 다르다. [PlayCanvas·SuperSplat 뷰어 문서][viewer]
- **렌더링 이미지·영상**. 카메라 위치 하나를 주면 이미지 한 장, 이동 경로를 주면 여러 시점을 이어 붙인 영상을 만들 수 있다. 품질을 평가할 때는 학습에 쓰지 않은 실제 사진과 비교한다. [원 논문 시점별 비교][3dgs]
- **깊이 영상·3D 메시**. 깊이 출력을 지원하는 구현에서 깊이 영상을 렌더링할 수 있다. 메시가 필요하면 깊이를 융합하거나 표면 복원에 맞춘 방법으로 삼각형 표면을 추출한다. 벽 간 거리나 단면을 보려면 실측 깊이와 표면 위치도 비교해야 한다. [2D Gaussian Splatting][2dgs] · [GS-SDF 논문][gs-sdf]

책장을 정면과 양옆에서 촬영하면 뷰어에서 책장 앞을 걸어가는 듯한 화면을 만들 수 있다. 책장 뒤를 관측하지 않았다면 카메라를 뒤로 돌렸을 때 빈 영역이나 흐릿한 부분이 남을 수 있다. 정면이 선명하더라도 선반의 깊이와 모서리 위치는 별도로 확인해야 한다. [NBGS의 RGB·깊이 평가][nbgs-results]

## 후속 연구

| 연구 | 다루는 문제 |
| --- | --- |
| **Mip-Splatting** · CVPR 2024 | 확대·축소할 때 생기는 계단 현상과 번짐을 줄인다. 촬영 영상의 해상도와 시점을 고려해 가우시안 크기를 제약하고, 화면에 투영할 때 픽셀 영역을 반영한다. [논문과 데모][mip] |
| **GS-SDF** · IROS 2025 | RGB 영상과 LiDAR 점군을 함께 사용한다. LiDAR로 표면을 학습하고 그 표면을 가우시안의 기하에 반영해, 새 시점 렌더링과 메시 복원을 함께 다룬다. [논문][gs-sdf] |
| **AffineGS** · NeurIPS 2026 | 단안 이미지에서 예측한 깊이를 이용한다. 이미지 위치에 따라 달라지는 깊이 오차를 보정해 가우시안이 추정한 표면을 개선한다. [논문과 비교 결과][affine] |
| **NBGS** · 2026년 11월 프리프린트 | 촬영 시점 사이의 이동 폭이 작아 깊이를 구하기 어려운 영상에 초점을 맞춘다. 희소 깊이의 불확실성을 학습에 반영한다. [논문][nbgs] |

[3dgs]: https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/
[3dgs-code]: https://github.com/graphdeco-inria/gaussian-splatting
[nerfstudio]: https://docs.nerf.studio/nerfology/methods/splat.html#data
[fast-livo2]: https://arxiv.org/abs/2408.14035
[gs-sdf-code]: https://github.com/hku-mars/GS-SDF
[viewer]: https://developer.playcanvas.com/user-manual/gaussian-splatting/viewing/
[2dgs]: https://arxiv.org/abs/2403.17888
[gs-sdf]: https://arxiv.org/abs/2503.10170
[mip]: https://niujinshuchong.github.io/mip-splatting/
[affine]: https://eldentse.github.io/AffineGS/
[nbgs]: https://arxiv.org/abs/2611.36925
[nbgs-results]: https://arxiv.org/html/2611.36925v1
