---
title: "LOAM (LiDAR Odometry and Mapping)"
slug: "loam"
date: "2026-12-31"
createdAt: "2026-12-31T16:43:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - LOAM
  - LeGO-LOAM
  - SLAM
  - Odometry
  - Mapping
summary: "회전식 LiDAR의 모서리·평면 특징을 이용한 스캔 정합과 지도 보정. KITTI Raw의 특징점 추출 예제."
---

[Ji Zhang · Sanjiv Singh, RSS 2014](https://www.roboticsproceedings.org/rss10/p07.pdf)

LiDAR가 한 번 스캔하는 동안 센서가 움직이면 같은 벽에서 얻은 점도 측정 시각에 따라 어긋난다. **LOAM**은 이 움직임을 짧은 간격으로 추정해 스캔을 보정하고, 더 긴 간격으로 주변 지도와 정합해 누적 오차를 줄인다.

<dl class="algorithm-io">
<dt>분류</dt><dd>특징 기반 3D LiDAR 오도메트리와 매핑</dd>
<dt>입력</dt><dd>회전식 LiDAR의 연속 포인트 클라우드, 스캔 라인과 스캔 내 측정 순서</dd>
<dt>출력</dt><dd>시작 좌표계 기준 위치(X, Y, Z)와 회전(롤, 피치, 요), 3D 특징 지도</dd>
</dl>

![KITTI Raw 0005 주행을 위에서 본 포인트 클라우드. 주황색 삼각형은 모서리 특징, 파란 점은 평면 특징이다.](./features.png)

*특징점 추출 재현 · KITTI Raw 0005, 프레임 15. 전체 123,103점에서 모서리 599점, 평면 1,203점을 선택했다. 그림은 센서 주변을 확대했다.*

<figure class="post-figure">

![LiDAR 입력에서 주기별 Odometry와 Mapping을 거쳐 자세를 출력하는 LOAM 구조](./odometry-mapping.png)

<figcaption>원 논문의 Odometry는 10 Hz로 상대 자세를 추정한다. 1 Hz로 갱신하는 Mapping의 보정값을 결합해 최종 자세를 10 Hz로 출력한다. <a href="https://www.roboticsproceedings.org/rss10/p07.pdf#page=3">Zhang·Singh, 2014, 그림 3</a></figcaption>
</figure>

## 특징점 추출

스캔 라인을 따라 이웃한 포인트를 비교한다. 넓은 노면에서는 앞뒤 포인트의 좌표가 부드럽게 이어지고, 모서리에서는 변화가 크다. 가려진 물체의 경계에서도 거리가 급변하므로 불연속 구간을 따로 다룬다.

위 그림은 [A-LOAM의 선택 규칙](https://github.com/HKUST-Aerial-Robotics/A-LOAM/blob/e51f88c12b483ce42dfa219783712c7234dc8c08/src/scanRegistration.cpp#L254-L391)을 NumPy로 옮겨 한 스캔에 적용한 결과다.

1. 수직각으로 스캔 라인을 복원한다. HDL-64 설정에서 라인 번호 0~50을 사용한다.
2. 같은 라인 앞뒤 5점씩의 좌표 합에서 중심점 좌표의 10배를 뺀다. 이 벡터의 길이를 제곱한 값이 특징 선택 점수다.
3. 라인마다 여섯 구간으로 나눈다. 구간별로 점수가 0.1보다 큰 점 중 상위 두 개를 **sharp**, 0.1보다 작은 점 중 하위 네 개를 **flat**으로 선택한다.
4. 선택한 점 주변은 다음 후보에서 제외한다. 같은 모서리에 특징점이 몰리는 현상을 줄인다.

원 논문은 라인을 네 구간으로 나눈다. 구현의 구간 수와 점수 기준에 따라 같은 스캔에서도 선택되는 포인트 수가 달라진다.

### 특징점 재현

[features.py](/content/downloads/blog/loam/features.py) · Python, NumPy

```bash
python features.py 2011_09_26_drive_0005_sync/velodyne_points/data/0000000015.bin
```

집계 범위는 한 스캔의 sharp·flat 특징점이다. 이전 스캔의 대응점 검색용으로 더 넓게 남기는 less sharp·less flat 집합은 집계에서 제외했다.

[KITTI Raw, Geiger 외](https://www.cvlibs.net/datasets/kitti/raw_data.php) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)

## 스캔 정합

- **모서리** — 현재 특징점에 가까운 이전 스캔의 두 점으로 직선을 구성한다. 현재 점에서 직선까지의 수직 거리를 줄인다.
- **평면** — 이전 스캔의 세 점으로 평면을 구성한다. 현재 점에서 평면까지의 법선 방향 거리를 줄인다.
- **시간 보정** — 한 바퀴를 도는 동안 센서도 움직인다. 스캔 안에서 측정한 시각에 맞춰 자세를 보간하고 대응점을 다시 찾는다.

넓은 도로의 지면은 센서 높이와 롤·피치 변화를 잘 드러낸다. 평평한 지면만으로는 그 위를 따라 움직인 X·Y와 요를 구분하기 어렵다. 이때 기둥이나 건물 모서리가 수평 이동과 회전에 추가 제약을 준다.

## 지도 정합

[원 논문](https://www.roboticsproceedings.org/rss10/p07.pdf)의 실험에서는 스캔 간 오도메트리를 **10 Hz**, 지도 정합을 **1 Hz**로 실행했다.

1. 오도메트리 결과를 누적해 지도 안에서 현재 센서의 초기 자세를 구한다.
2. 주변 지도에서 가까운 특징점을 모으고, 분포를 확인해 직선과 평면을 다시 구한다.
3. 지도와의 잔차를 줄여 자세를 보정한 뒤 새 특징점을 지도에 넣는다.
4. 다음 지도 정합이 끝나기 전까지는 마지막 보정 결과에 최신 오도메트리 변화를 반영한다.

이 과정은 현재 위치 주변의 지도에 스캔을 맞춘다. 한 바퀴 돌아 출발지에 도착했을 때 과거 키프레임을 찾아 궤적 전체를 고치는 [루프 클로저](/blog/loop-closure/)는 원본 LOAM에 포함되지 않는다.

<figure class="post-figure">

![실내 복도와 로비, 수목이 있는 도로와 과수원의 LiDAR 지도 및 현장 사진](./maps.jpg)

<figcaption>왼쪽부터 복도, 로비, 가로수길, 과수원이다. 복도에서는 긴 벽이 이어지고, 과수원에서는 나무 사이가 비어 있어 개별 줄기의 위치가 드러난다. <a href="https://www.roboticsproceedings.org/rss10/p07.pdf#page=7">Zhang·Singh, 2014, 그림 10</a></figcaption>
</figure>

## 원 논문의 누적 오차

복도에서는 카트를, 과수원에서는 지상 차량을 0.5 m/s로 이동시켰다. 저자들은 각 주행에서 누적된 위치 오차를 이동 거리로 나눴다. [논문 VII-A, 표 I](https://www.roboticsproceedings.org/rss10/p07.pdf)

<div class="post-compact-table">

| 환경 | 주행 1 | 주행 2 |
| --- | ---: | ---: |
| 복도 | 58 m · 0.9% | 46 m · 1.1% |
| 과수원 | 52 m · 2.3% | 67 m · 2.8% |

</div>

복도에서는 출발점에 돌아왔을 때의 위치 차이를, 과수원에서는 GPS/INS 기준 오차를 썼다. 복도 58 m 주행의 0.9%는 출발점과 도착점 사이에 약 52 cm가 남았다는 뜻이다. 중간 구간에서 궤적이 얼마나 벗어났는지는 이 값으로 알 수 없다.

## 구현과 변형

### A-LOAM

[Eigen과 Ceres로 구현한 LOAM](/blog/a-loam/). 이전 스캔을 기준으로 상대 자세를 구하고, 별도의 지도 정합 단계에서 누적 자세를 보정한다.

### LeGO-LOAM

[지상 로봇의 주행면을 이용한 LOAM](/blog/lego-loam/). 지면의 평면 특징으로 Z·롤·피치를 먼저 추정하고, 모서리 특징으로 X·Y·요를 구한다.

### F-LOAM

[로컬 특징 지도에 직접 정합하는 방식](/blog/f-loam/). 직전 두 자세로 초기 위치와 회전을 예측하고, 주변 지도에서 모서리와 평면을 찾아 자세를 갱신한다.
