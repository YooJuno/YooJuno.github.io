---
title: "KITTI Stereo Reconstruction"
slug: "kitti-reconstruction"
date: "2026-12-01"
createdAt: "2026-12-01T18:59:57+09:00"
updated: "2026-12-20"
category: "Reconstruction"
tags:
  - KITTI
  - Stereo Depth
  - Point Cloud
  - Surface Reconstruction
  - Lite Any Stereo V2
summary: "KITTI 02의 가로수 한 그루에서 시작해 5.07 km의 컬러 점군을 만들고, 그중 59 m의 도로를 삼각형 메시로 복원한 과정."
---

같은 도로를 왼쪽 카메라와 오른쪽 카메라로 동시에 찍으면 가까운 가로수는 두 사진에서 위치 차이가 크고, 멀리 있는 건물은 거의 같은 자리에 보인다. 두 카메라 사이의 간격을 알면 이 차이를 거리로 바꿀 수 있다. 차를 타고 가면서 이렇게 얻은 거리들을 한곳에 모으면 어떤 지도가 나올까.

[KITTI Odometry](https://www.cvlibs.net/datasets/kitti/eval_odometry.php)의 02번 주행 기록으로 도로를 복원했다. 8분 3초 동안 찍힌 영상이다. 영상에서 추정한 차량 경로는 약 5.07 km였다. 전체 경로의 모양은 점으로 남기고, 그중 약 59 m를 골라 노면과 담장이 이어지는 표면을 만들었다.

## 2600번 프레임에서 깊이 구하기

아래 그림은 그 59 m 구간의 한가운데다. 위 사진에서 오른쪽 가로수와 그 뒤의 나무들을 보면 아래 그림에서 색이 서로 다르다. 두 카메라가 본 위치 차이, 즉 **시차**를 깊이로 환산해 색으로 나타냈다.

<figure class="post-figure">

![KITTI 02 프레임 2600의 왼쪽 영상과 LAS2-S로 추정한 미터 깊이](./kitti02-depth.png)

<figcaption>왼쪽 영상에 대응하는 깊이다. 노란색은 가깝고 보라색은 멀다. 설정한 범위를 벗어나거나 스테레오 겹침이 없는 픽셀은 비워 뒀다.</figcaption>
</figure>

KITTI의 `image_0`과 `image_1`은 좌우의 같은 물체가 같은 높이에 오도록 정류한 흑백 영상이다. [Lite Any Stereo V2](https://arxiv.org/abs/2606.24457)의 작은 모델인 [LAS2-S](https://github.com/TomTomTommi/LiteAnyStereo)로 픽셀마다 가로 방향의 시차 `d`를 추정했다. 이 PC의 Intel N150에서 CPU로 실행했다.

```text
깊이 Z = fₓ × B / d
```

`B`는 보정 파일의 `P0`과 `P1`에서 구한 카메라 간격으로 약 0.537 m다. 초점거리 `fₓ`와 시차 `d`는 둘 다 픽셀 단위다. 전체 구간을 처리할 때 영상을 620 × 188로 줄였기 때문에 초점거리도 그 너비에 맞춰 줄여서 계산했다. 시차가 작은 먼 곳일수록 픽셀 한 칸 차이가 큰 거리 오차로 바뀐다. 이번에는 깊이가 1.8~45 m인 범위만 썼다.

왼쪽 영상의 픽셀과 깊이가 있으면 그 픽셀이 바라보는 3D 위치를 구할 수 있다. 색은 어디서 가져올까. 흑백 카메라와 같은 시점에 찍힌 컬러 영상 `image_2`가 있다. 3D 점을 `P2`로 이 영상에 투영하고, 그 자리에 있는 RGB를 읽었다. [라이다 점에 카메라 색을 입히는 계산](/blog/lidar-camera-projection/)과 같은 원리다.

## 이웃 사진에서도 같은 자리에 보일까

2600번에서 찾은 가로수가 2605번에서도 같은 위치에 있는지 확인하려면 그사이 차가 움직인 만큼 좌표를 옮겨야 한다. 여기에는 스테레오 영상으로 [RTAB-Map에서 추정한 카메라 자세](https://github.com/YooJuno/lidar-visual-slam)를 썼다.

각 점을 지도 좌표로 옮긴 뒤 앞뒤 두 키프레임씩, 촬영 위치가 30 m 이내인 이웃 영상에 다시 투영했다. 그 영상에서 읽은 깊이와 투영한 점의 깊이가 적어도 한 번은 허용 범위 안에 들어야 남겼다. 허용치는 0.50 m와 투영 깊이의 6% 중 큰 값이다. 5 m 앞에서는 50 cm, 20 m 앞에서는 1.2 m까지 차이를 허용한 셈이다.

| 프레임 | 후보 점 | 이웃에서 확인한 점 |
| --- | ---: | ---: |
| 2595 | 11,084 | 9,940 |
| 2600 | 11,004 | 9,538 |
| 2605 | 10,913 | 9,373 |
| 전체 933쌍 | 10,387,052 | 8,608,816 |

2600번의 통과율은 86.7%, 전체는 82.9%다. 연속해서 같은 방향으로 틀린 깊이도 이 검사를 통과할 수 있다. 도로의 높이나 폭이 실측과 얼마나 가까운지는 별도의 기준으로 확인해야 한다.

## 5 km는 점으로, 59 m는 면으로

같은 가로수가 여러 사진에 잡히면 그 주변에 점이 겹친다. 한 변이 30 cm인 격자 안의 점을 합쳤더니 전체 경로에 2,265,502점이 남았다. 아래 지도에서 주황색으로 표시한 곳이 2600번을 포함한 구간이다.

<figure class="post-figure">

![KITTI 02의 전체 컬러 포인트 클라우드 위에 카메라 궤적과 국소 메시 구간을 표시한 그림](./kitti02-global.png)

<figcaption>전체 3D 점군을 위에서 본 모습이다. 하늘색은 카메라 궤적, 주황색은 메시로 만든 약 59 m 구간이다.</figcaption>
</figure>

표면을 만들 때는 이 구간의 원본으로 돌아갔다. 2575~2635번의 연속된 61쌍을 931 × 282로 다시 처리했다. 원래 10 Hz 간격의 스테레오 주행 추정에 키프레임 사이의 자세 보정량을 보간해 적용했다.

처음에는 여러 깊이 영상을 격자에 쌓는 TSDF로 표면을 만들었다. 도로에 띠 모양 구멍이 남았다. 그래서 14 cm 격자로 모은 479,337점에서 표면이 향한 방향을 추정한 뒤 [Poisson 표면 복원](https://www.open3d.org/docs/release/tutorial/geometry/surface_reconstruction.html)으로 이웃 점을 이었다.

<figure class="post-figure">

![KITTI 02 도로 구간에서 복원한 컬러 메시를 여러 각도에서 본 회전 영상](./kitti02-mesh.gif)

<figcaption>약 59 m 구간에서 관측된 도로, 담장, 건물 외벽의 메시다. <a href="/content/videos/blog/kitti-reconstruction/kitti02-mesh.mp4">MP4</a></figcaption>
</figure>

Poisson은 관측이 드문 곳까지 이어 버릴 수 있다. 원본 점에서 42 cm보다 먼 정점과 관측 밀도가 낮은 부분을 잘라냈다. 남은 삼각형 744,006개를 다운로드용으로 250,000개까지 줄였다. 회전 영상에서 매끈하게 이어지는 노면에는 관측 사이를 메운 부분도 있다. 그 경계를 확인하려면 메시와 점군을 함께 보는 편이 좋다.

## Downloads

- [전체 컬러 점군 · PLY.gz](/content/downloads/blog/kitti-reconstruction/kitti02-point-cloud.ply.gz)
- [국소 컬러 메시 · GLB](/content/downloads/blog/kitti-reconstruction/kitti02-local.glb)
- [재현 코드 · 자세 · 평가 수치](/content/downloads/blog/kitti-reconstruction/reproduce.zip)

재현 파일 안의 `results/kitti02/frames.csv`에서 프레임별 통과 점 수를, `metrics.json`과 `mesh_metrics.json`에서 점군과 메시의 최종 수치를 확인할 수 있다.

KITTI 영상과 파생 결과물에는 KITTI의 라이선스를 적용한다. [KITTI 인용](https://www.cvlibs.net/datasets/kitti/) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
