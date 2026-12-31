---
title: "Visual SLAM"
slug: "visual-slam"
date: "2026-11-29"
updated: "2026-12-31"
category: "Perception"
tags:
  - Visual SLAM
  - Visual Odometry
  - ORB-SLAM
  - cuVSLAM
  - stella_vslam
summary: "영상에서 움직임을 구하는 VO, 3D 지도 구성, 재방문 검증과 최적화. ORB-SLAM·stella_vslam·cuVSLAM의 처리 방식."
---

**Visual SLAM**은 여러 시점의 영상에서 같은 장소를 관측해 카메라의 위치와 회전, 주변의 3D 구조를 함께 추정한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>카메라 기반 동시 위치 추정과 지도 작성</dd>
<dt>입력</dt><dd>단안·스테레오·RGB-D 영상과 카메라 보정값. 구성에 따라 IMU 추가</dd>
<dt>출력</dt><dd>카메라 궤적과 3D landmark 또는 표면 지도</dd>
</dl>

## Odometry

[Visual Odometry](/blog/visual-odometry/)는 연속 영상에서 카메라의 이동과 회전을 구한다. 왼쪽과 오른쪽 영상에 찍힌 같은 점의 시차는 **깊이**를, 시간에 따라 그 점이 영상 안에서 움직인 양은 **카메라 운동**을 추정하는 데 쓰인다.

<figure class="post-figure">

![주차장 연속 영상에서 역방향 광류 검사와 RANSAC으로 잘못된 특징점 대응을 제외한 결과](./optical-flow-inliers.png)

<figcaption>GL-VSLAM의 특징점 추적. 역방향 추적으로 빨간 대응을, RANSAC으로 초록 대응을 제외하면 파란 대응이 남는다. <a href="https://www.mdpi.com/1424-8220/25/24/7467#sensors-25-07467-f013">Li 외, 그림 13</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

<div class="post-compact-table">

| 분류 | 대표 구현 | 추정에 쓰는 정보 |
| --- | --- | --- |
| Feature-based | [LIBVISO2](https://www.cvlibs.net/software/libviso/) | 대응하는 특징점의 좌표 |
| Semi-direct | [SVO](/blog/visual-odometry/#svo) | 영상 패치의 밝기와 특징점의 투영 위치 |
| Direct | [DSO](https://arxiv.org/abs/1607.02565) | 여러 시점의 밝기 오차 |
| Learning-based | [DPVO](https://arxiv.org/abs/2208.04726) | 신경망이 추적한 패치의 대응과 가중치 |

</div>

단안 카메라에서는 이동 거리를 두 배로 늘리고 모든 3D 점을 두 배 멀리 두어도 같은 영상이 나온다. 스테레오는 두 카메라 사이의 실측 거리, RGB-D는 측정한 깊이로 축척을 결정한다.

## Mapping

[Visual Mapping](/blog/visual-mapping/)에서는 추적에 성공한 관측을 지도에 남긴다. 같은 벽을 봐도 지도에 기록하는 값이 다르다.

- **Sparse landmarks** — [ORB-SLAM](/blog/slam-where-am-i/)은 여러 keyframe에서 관측한 모서리를 triangulation으로 복원한다. 무늬가 없는 벽 중앙에는 점이 거의 남지 않는다.
- **Semi-dense depth** — [LSD-SLAM](https://cvg.cit.tum.de/research/vslam/lsdslam)은 밝기 변화가 큰 픽셀에서 inverse depth와 불확실성을 갱신한다.
- **TSDF fusion** — [KinectFusion](https://www.cs.jhu.edu/~misha/Fall13b/Papers/Newcombe11.pdf)은 깊이 영상에서 관측한 표면까지의 부호 있는 거리를 voxel마다 누적한다.
- **Surfel fusion** — [ElasticFusion](https://github.com/mp3guy/ElasticFusion)은 표면을 위치·법선·색을 가진 작은 원판으로 표현하고 같은 표면의 관측을 합친다.

<figure class="post-figure">

![Kinect 깊이 입력, 여러 관측을 결합한 얼굴 표면과 실내 3D 복원 결과](./kinectfusion-reconstruction.jpg)

<figcaption>KinectFusion의 첫 세 그림은 같은 얼굴이다. 한 프레임에서 비어 있던 얼굴 표면이 여러 방향의 깊이 관측을 합치면서 채워진다. 색은 표면의 법선 방향이다. <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ismar2011.pdf#page=1">Newcombe 외, 그림 1</a></figcaption>
</figure>

## Loop Closure

[Loop Closure](/blog/loop-closure/#visual-place-recognition)는 재방문한 두 시점 사이의 상대 변환을 구해 궤적에 제약을 추가한다.

1. **Place Recognition** — DBoW2는 특징점을 visual word로 바꿔 과거 영상을 검색한다. NetVLAD는 학습한 영상 descriptor로 유사한 장소를 찾는다.
2. **Geometric Verification** — 같은 장소처럼 보이는 영상 쌍에서 실제 3D 대응을 검증한다. 단안 ORB-SLAM은 RANSAC으로 이동·회전과 축척을 포함한 Sim(3)을 추정한다.

<figure class="post-figure">

![차량의 위치가 다른 두 교차로 영상에서 RANSAC 검증을 통과한 특징점 쌍](./loop-ransac.jpg)

<figcaption>같은 교차로를 다시 촬영한 두 영상. 오른쪽에만 차량이 보이지만 건물과 울타리에서는 대응점이 남는다. <a href="https://www.frontiersin.org/journals/neurorobotics/articles/10.3389/fnbot.2023.1301785/full#F4">Song 외, 그림 4</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

추적이 끊겨 **현재 위치**를 다시 찾는 작업은 Relocalization이다. [stella_vslam](/blog/stella-vslam/)은 저장한 지도의 3D 점과 현재 영상의 2D 점을 대응시켜 PnP로 카메라 자세를 구한다.

## Optimization

[SLAM Optimization](/blog/slam-optimization/)에서 조정하는 변수는 관측의 종류와 범위에 따라 달라진다.

- **Bundle Adjustment** — 여러 영상에 관측된 점의 reprojection error를 줄이도록 카메라 자세와 3D 점을 함께 보정한다. [DROID-SLAM](https://arxiv.org/abs/2108.10869)은 픽셀 단위의 대응과 신뢰도를 추정해 Dense Bundle Adjustment로 자세와 깊이를 갱신한다.
- **[Pose Graph Optimization](/blog/slam-optimization/#pose-graph)** — 각 keyframe의 카메라 자세가 노드다. 두 영상에서 구한 상대 자세를 제약으로 삼아 궤적을 보정한다. 단안 ORB-SLAM은 Essential Graph에서 위치와 회전, 축척을 함께 조정한다.

<figure class="post-figure">

![DROID-SLAM이 단안 영상으로 추정한 실내외 3D 구조와 카메라 자세](./droid-reconstruction.jpg)

<figcaption>DROID-SLAM의 단안 영상 실험. 하늘색 도형은 카메라의 위치와 방향이다. 왼쪽 위에서는 건물 주위를 이동하며 서로 다른 각도에서 촬영한 벽면이 하나의 지도로 이어진다. <a href="https://arxiv.org/pdf/2108.10869#page=7">Teed·Deng, 그림 3</a></figcaption>
</figure>

[cuVSLAM](/blog/cuvslam/)은 새 keyframe이 생길 때 주변 landmark를 보정하고, Loop Closure가 일어나면 전역 궤적을 다시 맞춘다. 로컬 최적화는 처음 지나는 구간에서도 계속 실행된다.

[LiDAR SLAM](/blog/lidar-slam/) · [Visual SLAM 실습](/blog/visual-slam-development-environment/) · [KITTI 02 Visual SLAM 구현 기록](/blog/kitti-visual-slam/) · [LiDAR와 카메라 융합](/blog/lidar-visual-slam/)
