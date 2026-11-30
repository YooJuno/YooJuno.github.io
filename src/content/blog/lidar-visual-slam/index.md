---
title: "LiDAR–Visual SLAM"
slug: "lidar-visual-slam"
date: "2026-11-30"
updated: "2026-11-30"
category: "Perception"
tags:
  - LiDAR
  - Sensor Fusion
  - RTAB-Map
  - Loop Closure
  - Occupancy Grid
summary: "KITTI 02의 같은 주행에서 스테레오와 스테레오 + Velodyne의 Loop Closure, 궤적, 2D Occupancy Grid를 비교한다."
---

KITTI 02의 **5.07 km 실제 도로 주행**에서 스테레오 카메라와 Velodyne을 함께 사용했다. 앞의 Visual SLAM 실험과 같은 도로다. 이번 C++ 재생기는 스테레오 odometry를 한 번 저장해 두 모드에 전달한다. RTAB-Map에서 Loop Closure의 상대 자세 정합과 2D Occupancy Grid의 입력을 바꿔 비교했다. [Visual SLAM](/blog/visual-slam/) · [C++ 레포](https://github.com/YooJuno/lidar-visual-slam)

## Front End

### LiDAR–Camera Calibration

같은 프레임 번호의 왼쪽 영상과 Velodyne 스캔을 읽는다. 공식 캘리브레이션의 `Tr`로 점을 LiDAR 좌표에서 왼쪽 카메라 좌표로 변환하고, `P0`로 픽셀에 투영한다. 앞쪽 1–60 m에 있는 점을 그린다. 여러 점이 같은 픽셀에 들어오면 가장 가까운 점을 사용한다. [KITTI 데이터와 캘리브레이션](https://www.cvlibs.net/datasets/kitti/eval_odometry.php)

<figure class="post-figure">

![KITTI 02의 왼쪽 카메라 영상 위에 실제 Velodyne 점을 깊이별 색으로 투영한 영상](./kitti02-projection.gif)

<figcaption>KITTI 02의 186.65–195.89초 구간이다. 가까운 점은 붉은색, 먼 점은 푸른색이다. <a href="/content/videos/blog/lidar-visual-slam/kitti02-projection.mp4">MP4</a></figcaption>
</figure>

### Stereo Odometry

좌우 영상에서 특징점의 깊이와 카메라 움직임을 계산한다. 저장한 프레임 번호, 타임스탬프, 6DoF pose, covariance를 두 실행에서 같이 사용했다. 그래프 갱신은 원래 영상 다섯 장마다 시도했고, 융합 모드는 해당 시각의 Velodyne 스캔을 함께 읽었다.

## Back End

RTAB-Map을 선택한 이유는 **같은 Pose Graph에서 영상 정합과 영상 + LiDAR ICP를 비교할 수 있기 때문**이다. 두 모드에서 공유 odometry로 인접 노드를 연결한다. 재방문 edge를 추가하면 동일한 최적화 설정으로 전체 Pose Graph를 갱신하고 보정된 자세로 지도를 만든다. 두 모드 모두 같은 형식으로 그래프와 격자를 저장한다. [RTAB-Map 등록 전략](https://introlab.github.io/rtabmap/api/latest/classrtabmap_1_1Rtabmap.html)

## Loop Closure

Front End는 영상에서 재방문 후보를 검색하고 상대 자세를 검증한다. Back End는 검증된 상대 자세를 Pose Graph의 edge로 사용한다.

| 설정 | Place Recognition | 재방문 상대 자세 |
| --- | --- | --- |
| Stereo | 영상 단어 검색 | 영상 특징의 기하 정합 |
| Stereo + LiDAR | 영상 단어 검색 | 영상으로 초기 자세를 구하고 LiDAR ICP로 보정 |

ICP는 점군을 0.40 m voxel로 줄인 뒤 최대 2.0 m 이내의 대응을 찾는다. 설정한 최소 대응 비율은 20%다. [C++ 설정](https://github.com/YooJuno/lidar-visual-slam/blob/main/cpp/replay.cpp)

입력은 스테레오 4,661프레임이다. 융합 실행에서 933개 시점의 실제 스캔을 불러왔다. 두 모드에 공통으로 남은 그래프 자세 **933개**를 같은 KITTI 기준과 3D 강체 정렬해 비교했다.

융합 모드는 436.09초에 촬영한 영상에서 96.95초의 도로를 다시 찾았다. 약 339.1초 간격이며, 영상 정합과 ICP를 거친 두 노드의 상대 이동 크기는 0.31 m였다. [검증된 loop pairs](https://github.com/YooJuno/lidar-visual-slam/blob/main/results/kitti02/fusion/loops.csv)

<figure class="post-figure">

![LiDAR 융합 실행이 연결한 KITTI 02의 935와 4205번 왼쪽 영상](./kitti02-revisit.jpg)

<figcaption>위는 앞선 통과, 아래는 재방문이다. 두 영상이 연결되면 Pose Graph는 전체 구간의 자세를 다시 계산한다.</figcaption>
</figure>

<figure class="post-figure">

![같은 KITTI 기준에 정렬한 스테레오와 LiDAR 융합 궤적 비교](./kitti02-trajectory.png)

<figcaption>갈색은 스테레오 단독, 청록색은 LiDAR 융합, 회색 점선은 공유 odometry, 진한 파선은 KITTI 기준이다. 범례의 수치는 위치 APE RMSE다.</figcaption>
</figure>

| 실행 | Stereo odometry | 그래프 자세 | Loop Edges | 위치 APE RMSE |
| --- | ---: | ---: | ---: | ---: |
| Stereo | 4,661/4,661 | 933 | 48 | 7.52 m |
| Stereo + LiDAR | 4,661/4,661 | 933 | 48 | 7.65 m |

공유 odometry의 위치 APE RMSE는 **13.22 m**였다. 두 모드는 48개 edge 중 47개의 재방문 쌍을 공유했다. 그래프 보정 후 위치 APE RMSE는 스테레오 7.52 m, 융합 7.65 m였다. [평가 수치](https://github.com/YooJuno/lidar-visual-slam/blob/main/results/kitti02/metrics.json)

## 2D Occupancy Grid

두 모드는 같은 높이 기준과 **0.50 m/셀**을 사용했다. 카메라 높이를 약 1.65 m로 두고, 바닥 기준 ±0.30 m를 지면으로 분류했다. 스테레오 모드는 disparity에서 구한 depth를, 융합 모드는 Velodyne 점군을 분류에 사용한다. 각 키프레임에서 센서부터 관측 지점까지의 셀을 갱신하고 보정된 자세로 관측을 합친다. PGM은 셀 상태, YAML은 셀 크기와 지도 원점을 담는다. [RTAB-Map 격자 생성 설정](https://github.com/introlab/rtabmap/blob/master/corelib/include/rtabmap/core/Parameters.h)

<figure class="post-figure">

![KITTI 02의 같은 40프레임에서 만든 스테레오 격자와 LiDAR 격자](./kitti02-grid-detail.png)

<figcaption>186.65–190.70초의 40프레임으로 만든 격자다. 스테레오 관측은 전방 도로를 채우고, Velodyne은 주행 방향의 옆과 뒤도 관측한다. 흰색은 free, 검은색은 occupied, 회색은 unknown이다.</figcaption>
</figure>

이 구간은 두 모드가 같은 odometry와 8개 키프레임을 사용했다. 주행 방향과 수직으로 뻗은 공간이 오른쪽 지도에도 들어가 있다.

<figure class="post-figure">

![KITTI 02 전체 주행을 같은 해상도로 그린 스테레오 기반 점유 격자와 Velodyne 기반 점유 격자](./kitti02-occupancy.png)

<figcaption>같은 지도 축과 0.50 m 해상도로 전체 주행을 표시했다. 두 격자는 각 실행에서 보정한 자세를 사용한다.</figcaption>
</figure>

| 실행 | 지도 크기 | Free | Occupied |
| --- | ---: | ---: | ---: |
| Stereo | 1,935×1,252 | 148,276 | 109,011 |
| Stereo + LiDAR | 1,962×1,298 | 163,249 | 286,348 |

[스테레오 PGM·YAML](https://github.com/YooJuno/lidar-visual-slam/tree/main/results/kitti02/stereo) · [융합 PGM·YAML](https://github.com/YooJuno/lidar-visual-slam/tree/main/results/kitti02/fusion)

## 실행 방법과 출처

C++ 빌드, KITTI 시퀀스 준비, 두 모드의 실행과 평가 명령을 레포에 정리했다. 실제 스테레오 영상과 Velodyne은 KITTI Odometry 02에서 가져왔고, 공개 기준 궤적은 사후 평가에 사용했다. [재현 명령](https://github.com/YooJuno/lidar-visual-slam#재현) · [KITTI 데이터와 인용](https://www.cvlibs.net/datasets/kitti/) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
