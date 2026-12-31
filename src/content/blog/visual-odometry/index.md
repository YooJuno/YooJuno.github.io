---
title: "VO (Visual Odometry)"
slug: "visual-odometry"
date: "2026-12-31"
createdAt: "2026-12-31T17:13:12+09:00"
category: "Perception"
tags:
  - Visual SLAM
  - Visual Odometry
  - LIBVISO2
  - SVO
  - DSO
  - DPVO
summary: "LIBVISO2의 특징점 대응, SVO의 패치 정렬, DSO의 밝기 오차, DPVO의 학습 기반 추적. 각 단계에서 카메라 자세와 깊이를 추정하는 방식."
---

**Visual Odometry**는 연속 영상에서 카메라의 상대 이동과 회전을 추정한다. [Visual SLAM](/blog/visual-slam/)에서는 이 움직임으로 현재 위치를 갱신하고 다음 영상에서 같은 지점이 나타날 위치를 예측한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>카메라 기반 상대 운동 추정</dd>
<dt>입력</dt><dd>시간순 영상과 카메라 보정값. Stereo에서는 좌우 카메라의 상대 위치와 회전 추가</dd>
<dt>출력</dt><dd>프레임 사이의 회전과 이동, 이를 누적한 카메라 궤적</dd>
</dl>

## 관측값과 오차

두 영상에 같은 창문 모서리가 찍혔다. 첫 영상에서 구한 3D 위치를 다음 영상으로 투영하면 카메라 자세에 따라 모서리의 예상 위치가 달라진다.

- **Reprojection Error**　예상 위치와 실제로 관측한 위치 사이의 픽셀 좌표 차이.
- **Photometric Error**　같은 지점을 관측한 두 영상에서 노출과 밝기 변화를 보정한 뒤 남은 밝기 차이.

<figure class="post-figure">

![두 시점의 좌우 카메라에 3D 점을 투영하고 이전 영상의 좌표로 다시 검증하는 과정](./stereo-reprojection.png)

<figcaption>두 시점의 좌우 영상에 같은 3D 점을 투영한다. 투영 위치와 관측 위치의 차이가 재투영 오차다. <a href="https://www.mdpi.com/2072-4292/11/1/67#remotesensing-11-00067-f005">Yoon·Kim, 그림 5</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

Feature-based와 Direct는 자세를 구할 때 어떤 오차를 줄이는지에 따른 구분이다. Learning-based는 신경망을 어디에 사용하는지에 따른 구분이다. DPVO는 대응점을 학습으로 찾고 자세는 재투영 오차를 줄여 구한다.

## Feature-based VO

### StereoScan과 LIBVISO2

[Geiger·Ziegler·Stiller, IEEE IV 2011][stereoscan]의 **StereoScan**은 Stereo 영상에서 카메라 운동을 구한 뒤 여러 시점의 깊이를 합쳐 3D 장면을 복원한다. [LIBVISO2][libviso]는 저자들이 공개한 VO 라이브러리다. 아래는 논문의 Stereo VO 단계다.

1. **Circular Matching**　현재 왼쪽 → 이전 왼쪽 → 이전 오른쪽 → 현재 오른쪽 → 현재 왼쪽 순서로 특징점을 추적한다. 처음과 같은 점으로 돌아온 대응만 남긴다.
2. **Triangulation**　이전 좌우 영상의 시차로 3D 위치를 구한다. 수평 정렬된 영상에서 깊이는 `Z = fₓ B / d`다. `B`는 두 카메라 사이의 거리, `d`는 시차다.
3. **RANSAC**　대응 세 쌍으로 이동과 회전의 후보를 추정한다. 이전 3D 점을 현재 좌우 영상에 각각 투영해 두 영상에서 잘 맞는 대응을 고른다.
4. **Gauss–Newton**　선택한 대응을 함께 사용해 좌우 영상의 재투영 오차 제곱합을 줄인다.

[논문 그림 6][stereoscan]의 Karlsruhe 실험은 1,344 × 391 영상, 10 Hz, RANSAC 50회 조건이다. 특징점 매칭에 **36.6 ms**, 매칭 결과로 운동을 추정하는 데 **4.3 ms**가 걸렸다. 두 시간 모두 이후의 고밀도 3D 복원 단계는 제외했다.

## Semi-direct VO

### SVO

[Forster·Pizzoli·Scaramuzza, ICRA 2014][svo]의 **Semi-Direct Visual Odometry**는 매 프레임에서 특징점을 새로 검출하고 기술자를 비교하는 비용을 줄였다.

1. **Sparse Image Alignment**　깊이를 아는 점 주위의 작은 영상 영역인 패치를 다음 프레임에 투영한다. 여러 패치의 밝기 오차를 함께 줄여 상대 자세를 구한다.
2. **Feature Alignment**　예측한 위치 주변에서 패치마다 따로 밝기 오차를 줄인다. 이때 각 특징점의 관측 위치가 픽셀보다 작은 단위로 조정된다.
3. **Pose Refinement**　조정한 위치와 3D 점의 투영 위치 사이의 오차를 줄여 카메라 자세를 다시 구한다.
4. **Depth Filter**　별도 매핑 과정에서 에피폴라 선을 따라 같은 점을 찾고, 반복 관측으로 깊이의 불확실성이 줄어든 점을 지도에 추가한다.

<figure class="post-figure">

<div class="post-figure-pair">

![SVO의 두 카메라 위치에서 관측한 특징점과 깊이 추정 구간](./svo-depth.png)

![드론이 이동하면서 짧아지는 분홍색 깊이 불확실성 구간](./svo-uncertainty.png)

</div>

<figcaption>같은 특징점을 두 시점에서 관측하면 삼각측량으로 깊이를 갱신할 수 있다. (a)에서 (c)로 갈수록 분홍색으로 표시한 깊이의 불확실성 구간이 짧아진다. <a href="https://github.com/uzh-rpg/rpg_svo/blob/master/Forster2014ICRA.pdf">Forster 외, 그림 5·6</a></figcaption>
</figure>

[논문 그림 13][svo]의 `fast` 설정에서 노트북 CPU(Intel i7, 2.8 GHz)의 프레임당 운동 추정 시간은 **3.04 ms**였다. 이 중 패치별 Feature Alignment가 1.73 ms를 차지했다. Depth Filter는 별도로 실행했다.

## Direct VO

### DSO

[Engel·Koltun·Cremers, IEEE TPAMI 2018][dso]의 **Direct Sparse Odometry**는 최근 Keyframe 여러 장에서 같은 지점의 밝기 차이를 줄여 자세와 깊이를 함께 구한다.

- **포인트 선택**　영상 전역에서 밝기 변화가 큰 픽셀을 고른다. 코너뿐 아니라 문틀처럼 한 방향으로 밝기가 변하는 곳도 포함된다.
- **Photometric Calibration**　카메라 응답 곡선과 렌즈 주변부의 광량 저하를 보정한다. 노출 시간과 프레임별 밝기 변수를 반영해 같은 지점의 패치를 비교한다.
- **Windowed Optimization**　여러 Keyframe의 자세, 각 점의 역깊이 `1/Z`, 카메라 내부 파라미터와 밝기 변수를 함께 갱신한다.
- **Marginalization**　윈도에서 제외하는 변수의 정보를 남은 변수에 대한 사전 제약으로 넘긴다.

<figure class="post-figure">

![DSO에서 새 키프레임을 추가한 뒤 밝기 오차를 최소화하고 오래된 프레임과 점을 제외하는 순서](./dso-window.png)

<figcaption>DSO의 키프레임 처리. 새 프레임을 추가하면 오른쪽 경로를 따라 자세와 깊이를 함께 갱신한다. <a href="https://www.mdpi.com/2218-6581/11/1/24#robotics-11-00024-f011">Macario Barros 외, 그림 11</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

[논문 그림 16][dso]은 TUM monoVO에서 활성 프레임 수와 포인트 수를 각각 바꾸어 궤적 정렬 오차를 비교했다. 이 실험에서는 활성 프레임 7장이나 포인트 500개를 넘어선 뒤의 개선 폭이 작았다. 저자들은 더 조밀한 복원을 위해 실시간 기본값으로 **7장과 2,000점**을 사용했다.

<figure class="post-figure">

![DSO가 복원한 세 실내 공간과 각 장면에서 추적한 픽셀의 깊이](./dso-landmarks.jpg)

<figcaption>위는 카메라 궤적과 복원한 3D 점, 아래는 각 장면의 깊이 추정 결과다. 색이 표시된 픽셀은 벽면보다 문틀과 가구의 윤곽에 집중된다. <a href="https://arxiv.org/pdf/1607.02565#page=16">Engel 외, 그림 23</a></figcaption>
</figure>

## Learning-based VO

### DPVO

[Teed·Lipson·Deng, NeurIPS 2023][dpvo]의 **Deep Patch Visual Odometry**는 선택한 패치만 여러 프레임에서 추적한다. 신경망이 예측하는 값은 각 패치가 영상에서 얼마나 더 움직여야 하는지와 그 추정의 신뢰도다.

1. **Patch Graph**　패치와 그 패치를 관측하는 프레임을 연결한다. 현재 자세와 역깊이로 패치를 각 영상에 투영한다.
2. **Update Operator**　투영 위치 주변에서 학습한 특징의 유사도를 계산한다. 패치 중심의 가로·세로 보정량과 방향별 가중치를 예측한다.
3. **Differentiable Bundle Adjustment**　수정한 목표 위치와 재투영 위치 사이의 가중 오차를 줄인다. 한 번의 네트워크 갱신마다 Gauss–Newton을 두 차례 적용해 카메라 자세와 패치 역깊이를 갱신한다.

<figure class="post-figure">

![DPVO에서 두 키프레임에 걸쳐 새로 선택한 패치와 후속 프레임까지 이어지는 궤적](./dpvo-tracks.jpg)

<figcaption>초록 선은 첫 번째 키프레임에서 고른 패치를 따라간다. 세 번째 영상이 새 키프레임이 되면 파란색 패치의 추적이 시작된다. <a href="https://papers.neurips.cc/paper_files/paper/2023/file/7ac484b0f1a1719ad5be9aa8c8455fbb-Paper-Conference.pdf#page=6">Teed 외, 그림 3</a></figcaption>
</figure>

### EuRoC 궤적 오차

[논문 표 3][dpvo]의 단안 실험은 EuRoC 11개 시퀀스에서 20 Hz 영상의 두 프레임 중 한 장을 사용했다. 시퀀스별 5회 실행의 중앙값을 구한 뒤 평균을 냈다.

<div class="post-compact-table">

| 설정 | 프레임당 패치 | 최적화 구간 | 평균 ATE |
| --- | ---: | ---: | ---: |
| Default | 96개 | 10프레임 | 0.105 m |
| Fast | 48개 | 7프레임 | 0.129 m |

</div>

단안 영상에서는 모든 3D 점의 깊이와 카메라 이동량을 같은 비율로 바꿔도 투영 위치가 같다. 위 궤적 오차(ATE)는 추정 궤적의 회전·이동·축척을 기준 궤적에 맞춘 뒤의 위치 오차다. 축척을 맞추기 전의 이동 거리 오차는 이 수치에 드러나지 않는다.

[Visual Mapping](/blog/visual-mapping/) · [Bundle Adjustment](/blog/slam-optimization/#bundle-adjustment)

[stereoscan]: https://www.cvlibs.net/publications/Geiger2011IV.pdf
[libviso]: https://www.cvlibs.net/software/libviso/
[svo]: https://github.com/uzh-rpg/rpg_svo/blob/master/Forster2014ICRA.pdf
[dso]: https://arxiv.org/pdf/1607.02565
[dpvo]: https://papers.neurips.cc/paper_files/paper/2023/file/7ac484b0f1a1719ad5be9aa8c8455fbb-Paper-Conference.pdf
