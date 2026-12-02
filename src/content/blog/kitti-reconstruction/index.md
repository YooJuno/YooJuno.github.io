---
title: "Lite Any Stereo V2"
slug: "kitti-reconstruction"
date: "2026-12-01"
createdAt: "2026-12-01T18:59:57+09:00"
updated: "2026-12-01"
category: "Reconstruction"
tags:
  - KITTI
  - Stereo Depth
  - Point Cloud
  - Surface Reconstruction
  - Lite Any Stereo V2
summary: "KITTI 02의 5.07 km 도로에서 LAS2-S로 스테레오 깊이를 구하고, 컬러 점군과 국소 3D 메시를 복원한다."
---

KITTI Odometry 02의 8분 3초 도로 주행을 카메라 영상으로 복원했다. 전체 구간의 **키프레임 933쌍**에서 깊이를 추정해 **컬러 점군 2,265,502점**을 만들었다. 약 59 m 구간은 연속 프레임 61쌍으로 다시 복원해 3D 메시로 내보냈다. [KITTI Odometry](https://www.cvlibs.net/datasets/kitti/eval_odometry.php)

## Reconstruction Models

| 모델 | 공개된 접근 | 이번 실행 |
| --- | --- | --- |
| Lite Any Stereo V2 | 정류된 좌우 영상에서 disparity 추정 | 공식 LAS2-S 가중치로 CPU 실행 |
| MetricTrail | metric depth prior와 local bundle adjustment를 사용하는 장거리 복원 | 공식 ViPE 구현은 CUDA 커널을 사용 |
| LingBot-Map 2.0 | 순차 영상에서 카메라 자세와 깊이를 함께 추정 | 공식 구현은 BF16 지원 CUDA GPU를 요구 |

이 PC의 Intel N150에서 실행 가능한 **LAS2-S**를 골랐다. KITTI 02처럼 정류된 스테레오 쌍에 baseline과 카메라 파라미터가 있으면 disparity를 미터 깊이로 바꿀 수 있다. [LAS2 논문](https://arxiv.org/abs/2606.24457) · [공식 코드와 가중치](https://github.com/TomTomTommi/LiteAnyStereo) · [MetricTrail](https://research.nvidia.com/labs/sil/projects/metrictrail/) · [LingBot-Map 2.0](https://github.com/Robbyant/lingbot-map-v2)

## Stereo Depth

- KITTI의 `image_0`과 `image_1`을 LAS2-S에 넣어 픽셀마다 두 영상 사이의 수평 이동량 `d`를 추정한다.
- `P0`·`P1`에서 읽은 초점거리와 0.537 m baseline으로 `Z = fₓB/d`를 계산한다. 전역 추론 해상도는 620×188이다.
- 깊이를 왼쪽 카메라 좌표의 3D 점으로 역투영한다. 같은 시점의 컬러 영상 `image_2`에 `P2`로 투영해 점의 RGB를 얻는다.

<figure class="post-figure">

![KITTI 02 프레임 2600의 왼쪽 영상과 LAS2-S로 추정한 미터 깊이](./kitti02-depth.png)

<figcaption>왼쪽 영상에 대응하는 깊이다. 노란색은 가깝고 보라색은 멀다. 설정한 범위를 벗어나거나 스테레오 겹침이 없는 픽셀은 비워 뒀다.</figcaption>
</figure>

## Global Point Cloud

스테레오 영상으로 구한 RTAB-Map 자세를 사용했다. 각 키프레임의 점을 지도 좌표로 옮기고 앞뒤 키프레임에 재투영했다. 적어도 한 이웃에서 깊이 차이가 `max(0.50 m, 0.06 × 투영 깊이)` 이내인 점을 남겼다. 후보 점 약 1,039만 개 중 약 861만 개가 이 검사를 통과했고, 0.30 m voxel로 합쳐 약 226만 점을 얻었다. [스테레오 자세를 만든 C++ 실행](https://github.com/YooJuno/lidar-visual-slam)

<figure class="post-figure">

![KITTI 02의 전체 컬러 포인트 클라우드 위에 카메라 궤적과 국소 메시 구간을 표시한 그림](./kitti02-global.png)

<figcaption>전체 3D 점군을 위에서 본 모습이다. 하늘색은 카메라 궤적, 주황색은 메시로 만든 약 59 m 구간이다.</figcaption>
</figure>

## Surface Reconstruction

프레임 **2575–2635**는 931×282에서 원래 10 Hz 간격으로 다시 추론했다. 연속 프레임의 stereo odometry에 키프레임 사이의 그래프 보정량을 보간해 적용했다.

Open3D TSDF로 표면을 만들었을 때 도로에 띠 모양 구멍이 남았다. 최종 메시는 0.14 m로 합친 국소 점군에서 법선을 추정한 뒤 **Poisson Surface Reconstruction**으로 만들었다. 원본 점에서 0.42 m보다 먼 정점과 관측 밀도가 낮은 부분을 제거하고, 다운로드할 메시를 **삼각형 250,000개**로 줄였다. Poisson은 가까운 관측 사이를 이어 주므로, 연결된 표면에는 보간 결과가 포함된다. [Open3D](https://github.com/isl-org/Open3D)

<figure class="post-figure">

![KITTI 02 도로 구간에서 복원한 컬러 메시를 여러 각도에서 본 회전 영상](./kitti02-mesh.gif)

<figcaption>약 59 m 구간에서 관측된 도로, 담장, 건물 외벽의 메시다. <a href="/content/videos/blog/kitti-reconstruction/kitti02-mesh.mp4">MP4</a></figcaption>
</figure>

## Downloads

- [전체 컬러 점군 · PLY.gz](/content/downloads/blog/kitti-reconstruction/kitti02-point-cloud.ply.gz)
- [국소 컬러 메시 · GLB](/content/downloads/blog/kitti-reconstruction/kitti02-local.glb)
- [재현 코드 · 자세 · 평가 수치](/content/downloads/blog/kitti-reconstruction/reproduce.zip)

이웃 깊이 일치율은 동일 장면의 관측이 서로 얼마나 맞는지 보여준다. 도로 표면의 절대 오차나 빈 영역까지 평가하려면 별도 기준 데이터가 필요하다. KITTI 영상과 파생 결과물에는 KITTI의 라이선스를 적용한다. [KITTI 인용](https://www.cvlibs.net/datasets/kitti/) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
