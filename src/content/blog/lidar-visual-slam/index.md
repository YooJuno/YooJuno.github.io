---
title: "LV-SLAM (LiDAR–Visual Simultaneous Localization and Mapping)"
slug: "lidar-visual-slam"
date: "2026-11-30"
createdAt: "2026-11-30T16:09:07+09:00"
updated: "2026-12-31"
category: "Perception"
tags:
  - LiDAR
  - Sensor Fusion
  - RTAB-Map
  - Loop Closure
  - Occupancy Grid
summary: "KITTI 02의 360° Velodyne 스캔을 전방 영상에 투영하고, LiDAR가 Loop Closure와 2D Occupancy Grid에 미치는 영향을 비교한다."
---

스테레오 영상으로 이동을 추정하고, 재방문한 곳의 상대 자세와 장애물 지도를 LiDAR로 보정한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>RTAB-Map 기반 Visual SLAM · LiDAR 융합</dd>
<dt>입력</dt><dd>스테레오 영상, 3D 포인트 클라우드, 센서 간 보정값</dd>
<dt>출력</dt><dd>그래프 최적화 후의 카메라 궤적과 2D 점유 격자 지도</dd>
</dl>

KITTI 02의 **5.07 km 실제 도로 주행**에서 스테레오 카메라와 Velodyne을 함께 사용했다. 세 실행에 동일한 stereo odometry를 넣고 **2D Occupancy Grid 입력**과 **Loop Closure의 LiDAR ICP 적용 여부**를 바꿨다. [Visual SLAM](/blog/visual-slam/) · [C++ 레포](https://github.com/YooJuno/lidar-visual-slam)

## Front End

### 360° LiDAR Range Image

Velodyne 한 바퀴의 점군을 방위각과 고도각으로 펼쳤다. 전방은 중앙에, 후방은 양끝에 이어진다. 가로축은 360°, 세로축은 +8°에서 −28°다. 각 셀에 가장 가까운 LiDAR 거리를 표시하고, 반사점이 없는 셀은 비워 둔다. [KITTI 센서 구성](https://www.cvlibs.net/datasets/kitti/setup.php)

<figure class="post-figure">

![위에는 Velodyne 360도 Range Image, 아래에는 같은 프레임을 전방 카메라에 투영한 영상](./kitti02-panorama.gif)

<figcaption>KITTI 02의 186.65–195.89초 구간이다. 위는 360° 스캔, 아래는 같은 시점의 전방 카메라 투영이다. 두 화면의 색은 LiDAR 거리로, 노랑은 가깝고 보라는 멀다. <a href="/content/videos/blog/lidar-visual-slam/kitti02-panorama.mp4">MP4</a></figcaption>
</figure>

### LiDAR–Camera Calibration

KITTI의 `Tr`은 LiDAR와 왼쪽 카메라 사이의 회전과 이동을 담는다. LiDAR 점에 `Tr`을 적용한 뒤 `P0`를 곱하고 깊이로 나누면 영상의 픽셀 좌표가 된다. 카메라 깊이 1–60 m이고 영상 안에 들어오는 점을 그린다. 한 픽셀에 점이 겹치면 카메라에 가장 가까운 점을 남긴다. 예를 들어 frame 1812의 전체 127,869점은 전방 영상의 20,160개 픽셀에 투영됐다. [KITTI 캘리브레이션](https://www.cvlibs.net/datasets/kitti/eval_odometry.php) · [C++ 투영 코드](https://github.com/YooJuno/lidar-visual-slam/blob/main/cpp/project_scan.cpp)

### Stereo Odometry

좌우 영상에서 특징점의 깊이와 카메라 움직임을 계산한다. 저장한 프레임 번호, 타임스탬프, 6DoF pose, covariance를 세 실행에서 같이 사용했다. 그래프 갱신은 원래 영상 다섯 장마다 시도했고, LiDAR를 쓰는 두 실행은 해당 시각의 Velodyne 스캔을 함께 읽었다.

## Back End

RTAB-Map에서 **같은 Pose Graph 최적화 설정**으로 영상 정합과 영상 + LiDAR ICP를 비교했다. 공유 odometry로 인접 노드를 연결하고, 재방문 edge를 추가하면 전체 Pose Graph를 갱신한다. 보정된 자세로 각 키프레임의 관측을 지도에 합친다. [RTAB-Map 등록 전략](https://introlab.github.io/rtabmap/api/latest/classrtabmap_1_1Rtabmap.html)

## Loop Closure

Front End는 영상에서 재방문 후보를 검색하고 상대 자세를 검증한다. Back End는 검증된 상대 자세를 Pose Graph의 edge로 사용한다.

| 설정 | 재방문 상대 자세 | Occupancy Grid |
| --- | --- | --- |
| Stereo | 영상 특징 정합 | 스테레오 depth |
| Stereo + LiDAR grid | 영상 특징 정합 | Velodyne |
| Stereo + LiDAR | 영상 특징 정합 후 LiDAR ICP | Velodyne |

세 실행 모두 영상 단어 검색으로 재방문 후보를 찾는다. ICP는 0.40 m voxel로 줄인 점군에서 2.00 m 이내의 대응을 찾는다. 실행 환경의 `Icp/MaxTranslation` 기본값은 0.20 m다. 이 값은 대응점 검색 거리와 별개로, 영상에서 구한 초기 자세에 허용할 이동 보정량을 제한한다. [C++ 설정](https://github.com/YooJuno/lidar-visual-slam/blob/main/cpp/replay.cpp) · [RTAB-Map 파라미터](https://github.com/introlab/rtabmap/blob/master/corelib/include/rtabmap/core/Parameters.h)

입력은 스테레오 4,661프레임이다. 세 실행에 공통으로 남은 그래프 자세 **933개**를 KITTI 기준과 3D 강체 정렬해 위치 APE RMSE를 계산했다. 개별 Loop Closure는 두 프레임 사이의 KITTI 상대 자세와 직접 비교했다.

융합 실행은 96.95초와 436.09초의 같은 도로를 연결했다. 이 edge가 추정한 이동량은 **0.31 m**, KITTI 기준 이동량은 **4.11 m**다. 이동 벡터를 직접 비교한 오차는 **4.08 m**였다. 재방문 장소는 찾았지만 두 차량 위치의 차이를 작게 추정한 사례다. [프레임 쌍별 비교](https://github.com/YooJuno/lidar-visual-slam/blob/main/results/kitti02/paired_loop_errors.csv)

<figure class="post-figure">

![LiDAR 융합 실행이 연결한 KITTI 02의 935와 4205번 왼쪽 영상](./kitti02-revisit.jpg)

<figcaption>위는 frame 935, 아래는 frame 4205다. 같은 도로를 약 339초 간격으로 통과했다.</figcaption>
</figure>

<figure class="post-figure">

![같은 KITTI 기준에 정렬한 스테레오와 LiDAR 융합 궤적 비교](./kitti02-trajectory.png)

<figcaption>갈색은 스테레오 단독, 청록색은 LiDAR 융합, 회색 점선은 공유 odometry, 진한 파선은 KITTI 기준이다. 범례의 수치는 위치 APE RMSE다.</figcaption>
</figure>

| 실행 | Stereo odometry | 그래프 자세 | Loop Edges | 위치 APE RMSE |
| --- | ---: | ---: | ---: | ---: |
| Stereo | 4,661/4,661 | 933 | 48 | 7.52 m |
| Stereo + LiDAR grid | 4,661/4,661 | 933 | 49 | 7.51 m |
| Stereo + LiDAR | 4,661/4,661 | 933 | 48 | 7.65 m |

공유 odometry의 위치 APE RMSE는 **13.22 m**였다. 스테레오 단독과 ICP 융합이 공통으로 채택한 **47쌍**의 상대 이동 오차 중앙값은 각각 **2.206 m와 2.208 m**였다. 이 주행에서는 세 실행의 채택 쌍이 조금 달랐고, ICP를 적용한 실행의 전체 궤적 오차가 소폭 높았다. [평가 수치와 지도 통계](https://github.com/YooJuno/lidar-visual-slam/blob/main/results/kitti02/metrics.json)

## 2D Occupancy Grid

키프레임마다 지면, 장애물, 그 사이의 자유 공간을 **0.50 m/셀**로 기록하고 보정된 자세를 사용해 합쳤다. 처음에는 바닥 높이 ±0.30 m를 지면으로 분류했다. 경사진 도로에서 지면점이 이 범위를 벗어나면서, 차량이 지나간 차로까지 장애물로 누적됐다. [RTAB-Map 격자 생성 설정](https://github.com/introlab/rtabmap/blob/master/corelib/include/rtabmap/core/Parameters.h)

동일한 933개 Velodyne 스캔과 저장된 Pose Graph로 격자만 다시 만들었다. 지면 후보 높이를 −1.50~1.20 m로 넓히고, 점의 표면 법선이 지면 방향과 이루는 각도(18°)와 이웃 점을 사용해 지면을 분류했다. 차체 위치가 occupied인 키프레임은 **434/933 → 0/933**으로 줄었다. LiDAR를 지도에만 쓴 대조군에서도 같은 현상이 줄었다. [재분류 C++ 코드](https://github.com/YooJuno/lidar-visual-slam/blob/main/cpp/rebuild_lidar_grid.cpp) · [궤적 셀 비교](https://github.com/YooJuno/lidar-visual-slam/blob/main/results/kitti02/grid_quality.json)

<figure class="post-figure">

![같은 LiDAR 지도 구간에서 고정 높이 기준과 표면 법선 기반 지면 분류를 비교한 그림](./kitti02-grid-detail.png)

<figcaption>파란 선은 두 그림에 공통으로 표시한 차체 궤적이다. 왼쪽은 도로 위 검은 띠가 궤적을 덮고, 오른쪽은 도로가 열리고 양옆 경계가 남는다. 흰색은 free, 검은색은 occupied, 회색은 unknown이다.</figcaption>
</figure>

<figure class="post-figure">

![KITTI 02 전체 주행을 같은 해상도로 그린 스테레오 기반 점유 격자와 Velodyne 기반 점유 격자](./kitti02-occupancy.png)

<figcaption>스테레오 지도와 지면을 다시 분류한 LiDAR 융합 지도다. 같은 지도 축과 0.50 m 해상도로 전체 주행을 표시했다.</figcaption>
</figure>

| 실행 | 지도 크기 | Free | Occupied |
| --- | ---: | ---: | ---: |
| Stereo | 1,935×1,252 | 148,276 | 109,011 |
| Stereo + LiDAR grid | 1,954×1,297 | 345,058 | 112,368 |
| Stereo + LiDAR | 1,954×1,297 | 345,168 | 112,217 |

차체 위치 검사는 차량이 통과한 지점과 격자의 일관성을 본다. 도로 바깥과 동적 장애물까지 평가하려면 별도의 기준 지도가 필요하다. PGM은 셀 상태, YAML은 해상도와 원점을 담는다. [변경 전 PGM·YAML](https://github.com/YooJuno/lidar-visual-slam/tree/main/results/kitti02/fusion-fixed-height) · [변경 후 PGM·YAML](https://github.com/YooJuno/lidar-visual-slam/tree/main/results/kitti02/fusion)

## 실행 방법과 출처

C++ 빌드, KITTI 시퀀스 준비, 세 모드의 실행과 평가 명령을 레포에 정리했다. 실제 스테레오 영상과 Velodyne은 KITTI Odometry 02에서 가져왔고, 공개 기준 궤적은 사후 평가에 사용했다. [재현 명령](https://github.com/YooJuno/lidar-visual-slam#재현) · [KITTI 데이터와 인용](https://www.cvlibs.net/datasets/kitti/) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
