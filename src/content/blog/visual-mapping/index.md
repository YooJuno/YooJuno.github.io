---
title: "Visual Mapping"
slug: "visual-mapping"
date: "2026-12-31"
createdAt: "2026-12-31T17:12:10+09:00"
category: "Perception"
tags:
  - Visual SLAM
  - Mapping
  - Triangulation
  - TSDF
  - Surfel
summary: "ORB-SLAM의 3D 특징점, LSD-SLAM의 역깊이, KinectFusion의 TSDF, ElasticFusion의 Surfel. 지도 표현과 반복 관측에 따른 갱신 방식."
---

**Visual Mapping**은 [Visual SLAM](/blog/visual-slam/)에서 여러 시점의 관측을 하나의 좌표계에 모아 주변의 3D 구조를 복원하고 갱신하는 단계다.

<dl class="algorithm-io">
<dt>분류</dt><dd>Visual SLAM · 지도 생성과 갱신</dd>
<dt>입력</dt><dd>영상, 카메라 보정값, 추정한 카메라 자세. 깊이 센서를 쓰는 경우 Depth Map 추가</dd>
<dt>출력</dt><dd>3D 랜드마크, 키프레임별 깊이 지도 또는 3D 표면 모델</dd>
</dl>

## 지도 표현

문이 있는 흰 벽을 촬영하면 모서리와 문틀에서는 영상 간 대응을 찾기 쉽다. 무늬가 없는 벽 한가운데는 밝기만으로 같은 지점을 구분하기 어렵다. 깊이 센서가 벽까지의 거리를 측정할 수 있다면 이 부분도 표면으로 복원할 수 있다.

<div class="post-compact-table">

| 시스템 | 지도에 저장하는 값 | 갱신 알고리즘 |
| --- | --- | --- |
| ORB-SLAM | 특징점의 3D 좌표와 관측 기록 | Triangulation · Local BA |
| LSD-SLAM | 픽셀별 역깊이와 분산 | Inverse Depth Filtering |
| KinectFusion | 복셀별 거리와 가중치 | TSDF Fusion |
| ElasticFusion | 작은 표면 조각의 위치·법선·색상 | Surfel Fusion |

</div>

## Triangulation과 Local BA

[단안 ORB-SLAM](/blog/slam-where-am-i/)에서는 같은 특징점을 관측한 두 키프레임으로 새 지도점을 만든다.

1. **대응점 검색** — 현재 키프레임과 지도점을 공유하는 이웃 키프레임에서 ORB 기술자를 비교한다. 에피폴라 제약을 벗어난 대응은 제외한다.
2. **Triangulation** — 두 카메라에서 대응 픽셀로 향하는 광선으로 3D 위치를 추정한다. 두 영상 모두에서 깊이가 양수인지, 시차가 충분한지, 재투영 오차와 특징점 크기가 허용 범위에 드는지 검사한다.
3. **Local Bundle Adjustment** — 현재 키프레임과 이웃 키프레임의 자세, 이들이 관측한 지도점의 위치를 함께 조정한다. 같은 지도점을 보는 바깥쪽 키프레임은 자세를 고정한 채 관측만 사용한다.

제자리에서 회전하면 두 광선의 출발점이 같다. 이때는 대응점을 정확히 찾아도 깊이를 결정할 수 없다.

[Mur-Artal 외, IEEE T-RO 2015, VI-C·D](https://arxiv.org/pdf/1502.00956#page=8) · [SLAM Optimization](/blog/slam-optimization/)

## Inverse Depth Filtering

LSD-SLAM은 키프레임에서 밝기 변화가 충분한 픽셀을 골라 **역깊이** `ρ = 1/Z`와 그 분산을 저장한다. 멀리 있는 점일수록 ρ는 0에 가까워진다.

- **탐색** — 기존 역깊이와 분산으로 다음 영상의 에피폴라 선 위에 탐색 구간을 정한다. 구간 안에서 주변 밝기 패턴이 일치하는 위치를 찾는다.
- **갱신** — 새로 측정한 역깊이가 기존 추정과 일치하면 분산이 작은 쪽에 더 큰 가중치를 두어 결합한다.
- **관측 한계** — 문틀처럼 경계가 뚜렷해도 탐색 방향이 경계와 평행하면 선을 따라 밝기가 거의 변하지 않아 대응 위치가 불분명하다.

[Engel 외, ECCV 2014](https://doi.org/10.1007/978-3-319-10605-2_54) · [LSD-SLAM의 역깊이 갱신 코드](https://github.com/tum-vision/lsd_slam/blob/master/lsd_slam_core/src/DepthEstimation/DepthMap.cpp#L358-L408)

## TSDF Fusion

KinectFusion은 공간을 3D 격자로 나누고 복셀마다 **Truncated Signed Distance Function** 값과 관측 가중치를 저장한다.

1. 현재 자세로 복셀 중심을 깊이 영상에 투영한다.
2. 해당 광선을 따라 측정한 표면이 복셀보다 멀면 양수, 가까우면 음수로 거리를 기록한다. 거리 크기는 정해진 범위로 제한하고 표면보다 한참 뒤에 가려진 복셀은 갱신에서 제외한다.
3. 기존 값과 새 관측을 가중평균한다. 인접 복셀 사이에서 부호가 바뀌는 지점을 보간해 **TSDF 값이 0인 표면**을 찾는다.

<figure class="post-figure">

![같은 복도 두 곳과 안뜰을 확장형 지도와 고정 크기 격자로 각각 복원한 결과](./tsdf-volume-extent.png)

<figcaption>왼쪽은 OwlFusion, 오른쪽은 고정 크기 격자로 복원한 결과다. 첫 번째 복도에서 격자 범위에 따라 남는 벽의 길이가 달라진다. <a href="https://www.mdpi.com/2504-446x/7/6/358#drones-07-00358-f005">Gou 외, 그림 5</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

원 논문의 균일 격자에서는 같은 공간에서 복셀 한 변의 길이를 절반으로 줄이면 저장할 복셀 수가 8배가 된다.

[Newcombe 외, ISMAR 2011](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ismar2011.pdf#page=5)

## Surfel Fusion

ElasticFusion은 관측한 표면을 작은 원판인 **Surfel**로 표현한다. 각 원판에는 중심 좌표, 법선, 색상, 반경, 가중치와 관측 시각이 있다.

- **관측 결합** — 현재 시점에서 보이는 활성 Surfel을 영상에 투영한다. 깊이 차이와 법선 방향 등을 기준으로 [대응하는 Surfel](https://github.com/mp3guy/ElasticFusion/blob/master/Core/Shaders/data.vert#L102-L146)을 찾아 관측을 반영한다. 새로 드러난 표면에는 Surfel을 추가한다.
- **재방문 보정** — 최근 관측한 표면과 과거에 만든 비활성 표면이 겹치면 대응을 구한다. Deformation Graph의 노드별 변환을 최적화해 주변 Surfel의 위치와 법선을 함께 바꾼다.

<figure class="post-figure">

![같은 실내 RGB-D 장면을 네 가지 방식으로 복원한 3D 지도. 오른쪽 끝은 ElasticFusion이다.](./rgbd-dynamic-surfaces.png)

<figcaption>같은 테이블을 복원한 결과. 오른쪽 끝 ElasticFusion 지도에는 촬영 중 움직인 물체의 일부가 테이블 가장자리에 남아 있다. <a href="https://www.mdpi.com/1424-8220/23/7/3529#sensors-23-03529-f007">Lu 외, 그림 7</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

<figure class="post-figure">

![ElasticFusion에서 최근 관측한 표면과 과거 표면을 다시 맞추는 열 단계](./elasticfusion-loop.png)

<figcaption>아래 줄 (vii)의 빨간 선은 최근 관측한 표면과 과거에 저장한 회색 표면 사이의 대응이다. (viii)에서 전역 루프 보정을 거치면 어긋난 두 표면이 겹친다. <a href="https://www.roboticsproceedings.org/rss11/p01.pdf#page=2">Whelan 외, 그림 2</a></figcaption>
</figure>

### ICL-NUIM 표면 오차

[Whelan 외, RSS 2015, 표 III](https://www.roboticsproceedings.org/rss11/p01.pdf#page=7)는 합성 노이즈를 포함한 거실 장면에서 복원한 각 점과 기준 3D 모델의 가장 가까운 표면 사이 거리를 평균했다.

<div class="post-compact-table">

| 구성 | kt0 | kt1 | kt2 | kt3 |
| --- | ---: | ---: | ---: | ---: |
| Frame-to-model | 98 mm | 7 mm | 11 mm | 107 mm |
| ElasticFusion | 7 mm | 7 mm | 8 mm | 28 mm |

</div>

`kt0`에서는 재방문 시 표면을 보정해 평균 오차가 98 mm에서 7 mm로 줄었다. 이미 지도에 담긴 곳을 다시 지나지 않은 `kt1`에서는 두 구성이 같은 결과를 냈다. 이 지표는 복원된 점의 위치만 평가하므로 지도에 누락된 표면의 면적은 알 수 없다.
