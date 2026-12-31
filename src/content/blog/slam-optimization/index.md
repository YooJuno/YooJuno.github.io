---
title: "SLAM Optimization"
slug: "slam-optimization"
date: "2026-12-31"
createdAt: "2026-12-31T17:12:13+09:00"
category: "Perception"
tags:
  - SLAM
  - Bundle Adjustment
  - Pose Graph
  - iSAM2
summary: "Bundle Adjustment와 Pose Graph의 관측값과 잔차. Gauss–Newton, Levenberg–Marquardt의 자세 갱신과 iSAM2의 증분 계산."
---

**SLAM Optimization**은 여러 시점의 관측과 추정값 사이의 오차를 줄이도록 센서 자세와 지도 좌표를 조정하는 과정이다.

<dl class="algorithm-io">
<dt>분류</dt><dd>SLAM Backend · 비선형 최소제곱 최적화</dd>
<dt>입력</dt><dd>초기 자세, 관측값과 불확실성, 필요에 따라 3D Landmark 초기 좌표</dd>
<dt>출력</dt><dd>보정된 자세와 궤적. Bundle Adjustment에서는 3D Landmark 좌표도 갱신</dd>
</dl>

## 관측값과 잔차

같은 건물을 두 번 촬영했다. 두 영상에서 창문 모서리의 픽셀 좌표까지 알고 있으면 **Bundle Adjustment**에 쓸 수 있다. 두 카메라 사이의 회전과 이동만 남겼다면 **Pose Graph**에 상대 자세 제약을 추가할 수 있다.

### Bundle Adjustment

[Visual SLAM](/blog/visual-slam/)에서 한 Landmark를 여러 Keyframe이 관측하면 각 영상에 **Reprojection Error**가 하나씩 생긴다.

- **변수**　카메라 자세 Xᵢ와 3D Landmark 위치 Pⱼ.
- **관측**　영상 i에 기록한 점 j의 픽셀 좌표 uᵢⱼ.
- **잔차**　`rᵢⱼ = uᵢⱼ − π(Xᵢ⁻¹ Pⱼ)`. 지도 좌표의 점을 카메라 좌표로 옮겨 투영한 위치와 관측 위치의 차이.

같은 3D 점을 세 영상에서 관측했다면 점을 한 번 옮길 때 세 영상의 잔차가 모두 달라진다. [ORB-SLAM](/blog/slam-where-am-i/)의 Local Bundle Adjustment는 주변 Keyframe과 Map Point를 함께 조정하고, 같은 점을 관측한 다른 Keyframe의 자세는 고정한다. [논문 VI-D절](https://arxiv.org/pdf/1502.00956)

### Pose Graph Optimization

[LiDAR SLAM](/blog/lidar-slam/)에서 두 스캔을 정합해 얻은 상대 자세도 같은 형식의 제약으로 쓸 수 있다.

- **변수**　센서 좌표계를 지도 좌표계로 옮기는 각 시점의 자세 Xᵢ, Xⱼ.
- **관측**　Odometry 또는 [Loop Closure](/blog/loop-closure/)로 측정한 j에서 i로의 상대 변환 Zᵢⱼ.
- **잔차**　`rᵢⱼ = Log(Zᵢⱼ⁻¹ Xᵢ⁻¹ Xⱼ)`. 측정값과 궤적에서 계산한 상대 변환의 차이를 이동·회전 벡터로 표현.

상대 관측만 있으면 궤적 전체를 같은 방향으로 옮기거나 돌려도 잔차가 그대로다. 보통 첫 자세를 고정해 기준 좌표계를 정한다. 단안 영상만 쓰는 Bundle Adjustment에는 축척을 정할 조건도 필요하다.

## 비선형 최소제곱

Bundle Adjustment와 Pose Graph는 추정할 변수와 잔차를 정의한다. 두 문제 모두 Gauss–Newton이나 Levenberg–Marquardt로 풀 수 있다.

각 잔차를 관측 공분산의 역행렬 Ωₖ로 가중해 `∑ₖ rₖᵀ Ωₖ rₖ`를 최소화할 수 있다. 관측을 더 정확하다고 가정할수록 해당 잔차에 큰 가중치가 걸린다.

[Loop Closure의 KITTI 02 사례](/blog/loop-closure/)에서 실제 **4.11 m** 떨어진 두 위치의 정합 결과는 **0.31 m**였다. 이 상대 변환에 과도한 가중치를 주면 정합 잔차가 줄면서도 두 위치의 추정 거리는 실제보다 짧아진다.

### Gauss–Newton

1. 현재 추정값에서 가중치를 반영한 잔차 r과 Jacobian J를 계산한다.
2. 선형 근사 `r + JΔ`의 제곱합을 최소화하는 보정량 Δ를 구한다. 정규방정식은 `JᵀJΔ = −Jᵀr`이다.
3. 위치와 회전에 보정량을 적용하고 새 자세에서 다시 선형화한다.

### Levenberg–Marquardt

`(JᵀJ + λI)Δ = −Jᵀr`처럼 감쇠항을 추가한다. 실제 비용이 선형 근사로 예측한 만큼 줄면 λ를 낮춘다. 비용이 오르면 갱신을 취소하고 λ를 키워 보정 폭을 줄인다. [Ceres Solver의 Trust Region 알고리즘](https://ceres-solver.readthedocs.io/latest/nnls_solving.html#levenberg-marquardt)

## iSAM2

[Kaess 외, *iSAM2* (2012)](https://www.cs.cmu.edu/~kaess/pub/Kaess12ijrr.html)는 관측이 한 건씩 추가될 때 이전 계산을 재사용할 수 있는 범위를 **Bayes Tree**로 관리한다.

1. 새 관측에 연결된 변수에서 트리의 루트까지 영향을 받는 경로를 찾는다.
2. 추정값이 선형화 기준에서 크게 변한 변수를 골라 관련 관측을 다시 선형화한다.
3. 영향을 받은 부분을 다시 분해하고, 바뀌지 않은 하위 트리를 연결한다.

<figure class="post-figure post-figure--diagram">

![x₁과 x₃ 사이에 관측을 추가하기 전과 후의 Bayes Tree. 오른쪽 초록색 하위 트리는 그대로 유지된다.](./isam2-bayes-tree.png)

<figcaption>파란 점선으로 표시한 제약을 추가하면 빨간 점선 안의 노드만 다시 계산한다. 초록색 하위 트리는 그대로 연결한다. <a href="https://www.cs.cmu.edu/~kaess/pub/Kaess12ijrr.pdf#page=8">Kaess 외, 그림 6</a> 인용.</figcaption>
</figure>

### 논문의 처리 시간

저자들이 3D 시뮬레이션에서 측정한 업데이트당 평균 시간이다. iSAM2는 단일 스레드에서 10단계마다 재선형화 여부를 확인했다. [논문 표 1](https://www.cs.cmu.edu/~kaess/pub/Kaess12ijrr.pdf#page=14)

<div class="post-compact-table">

| 데이터 | 자세 수 | iSAM1 | iSAM2 |
| --- | ---: | ---: | ---: |
| Sphere2500 | 2,500 | 21.7 ms | 30.4 ms |
| Torus10000 | 10,000 | 86.4 ms | 35.2 ms |

</div>

<figure class="post-figure post-figure--diagram">

![시뮬레이션 궤적의 최적화 전후 비교. 위는 Sphere2500, 아래는 Torus10000.](./isam2-sphere-torus.png)

<figcaption>오도메트리를 누적한 궤적(왼쪽)과 iSAM2 보정 결과(오른쪽). 위는 구면, 아래는 고리 표면을 주행한 시뮬레이션이다. <a href="https://www.cs.cmu.edu/~kaess/pub/Kaess12ijrr.pdf#page=13">Kaess 외, 그림 13</a> 인용.</figcaption>
</figure>

Torus10000에서 iSAM2는 평균 35.2 ms, 최대 **487 ms**가 걸렸다. 재선형화 대상이 늘면 트리에서 다시 계산할 부분도 커진다. Sphere2500에서는 iSAM1의 평균 시간이 더 짧았다.

## 구현

- [GTSAM](https://gtsam.org/tutorials/intro.html)　Factor Graph 구성과 iSAM2 증분 업데이트.
- [g2o](https://ieeexplore.ieee.org/document/5979949/)　자세와 Landmark를 Vertex로, 관측을 Edge로 표현하는 그래프 최적화 라이브러리.
- [Ceres Solver](https://ceres-solver.readthedocs.io/latest/nnls_tutorial.html)　Parameter Block과 Residual Block으로 Bundle Adjustment와 Pose Graph 구성.
