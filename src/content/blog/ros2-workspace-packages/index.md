---
title: "ROS 2 워크스페이스와 패키지 구성"
slug: "ros2-workspace-packages"
date: "2025-03-01"
updated: "2026-12-04"
category: "시스템 통합"
tags: [ROS2, colcon, ament]
summary: "ROS 2 워크스페이스를 빌드하고 Python과 C++ 노드를 실행한다."
---

Ubuntu 24.04에서 ROS 2 Jazzy와 Bash를 사용한다. Python과 C++로 각각 노드를 만든 뒤 `ros2 run`이 어느 워크스페이스의 실행 파일을 찾는지 확인한다.

## 1. 워크스페이스 구조

![설치된 ROS 2 underlay 위에서 워크스페이스를 빌드하고 install 환경을 읽어 실행하는 구조](./workspace-layers.svg)

```text
ros2_ws/
├── src/       패키지 소스
├── build/     중간 빌드 결과
├── install/   설치된 실행 파일과 환경 설정
└── log/       빌드 로그
```

`ament`는 ROS 패키지의 빌드 규칙을 제공하고 `colcon`은 패키지들을 의존성 순서대로 빌드한다. 새 의존성을 추가하면 `package.xml`에 적고 C++ 패키지의 경우 CMake 설정에도 반영한다.

설치된 `/opt/ros/jazzy`는 underlay, 그 위에 개발하는 워크스페이스는 overlay가 된다. overlay의 패키지가 같은 이름의 underlay 패키지를 가릴 수 있다. [공식 워크스페이스 설명](https://github.com/ros2/ros2_documentation/blob/jazzy/source/Tutorials/Beginner-Client-Libraries/Creating-A-Workspace/Creating-A-Workspace.rst).

## 2. 패키지 생성과 빌드

Jazzy, colcon, rosdep이 준비된 환경에서 실행한다.

```bash
source /opt/ros/jazzy/setup.bash
mkdir -p ~/ros2_ws/src
cd ~/ros2_ws/src
ros2 pkg create study_nodes --build-type ament_python --license Apache-2.0 --dependencies rclpy std_msgs
cd ~/ros2_ws
rosdep install --from-paths src --ignore-src -r -y
colcon build --symlink-install --packages-select study_nodes
```

`rosdep`을 처음 쓴다면 데이터베이스를 초기화하고 갱신한다. 빌드는 새 터미널에서 `/opt/ros/jazzy/setup.bash`를 읽고 시작하면 다른 워크스페이스에 설치된 패키지가 섞이는 일을 줄일 수 있다.

| 옵션 | 범위 |
| --- | --- |
| 옵션 없음 | 워크스페이스의 패키지 전체 |
| `--packages-select study_nodes` | 지정한 패키지를 빌드한다. 의존 패키지는 미리 준비한다. |
| `--packages-up-to study_nodes` | 지정 패키지와 워크스페이스 내 빌드 의존성 |
| `--symlink-install` | 가능한 파일을 심볼릭 링크로 설치한다. C++ 소스나 실행 파일 등록을 바꾸면 다시 빌드한다. |

## 3. Python 노드와 실행 파일

`src/study_nodes/study_nodes/talker.py`에 저장하는 예시다.

```python
import rclpy
from rclpy.node import Node
from std_msgs.msg import String


class Talker(Node):
    def __init__(self):
        super().__init__("study_talker")
        self.publisher = self.create_publisher(String, "chatter", 10)
        self.timer = self.create_timer(1.0, self.publish_message)

    def publish_message(self):
        self.publisher.publish(String(data="hello"))


def main(args=None):
    rclpy.init(args=args)
    node = Talker()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        if rclpy.ok():
            rclpy.shutdown()
```

생성된 `setup.py`의 `entry_points`에서 `talker`라는 실행 이름을 `talker.py`의 `main` 함수와 연결한다.

```python
entry_points={
    "console_scripts": [
        "talker = study_nodes.talker:main",
    ],
}
```

워크스페이스 루트에서 앞의 `colcon build` 명령을 다시 실행한다. 아래 명령은 별도의 실행 터미널에서 입력한다.

```bash
source /opt/ros/jazzy/setup.bash
source ~/ros2_ws/install/local_setup.bash
ros2 run study_nodes talker
```

`local_setup.bash`는 해당 워크스페이스의 환경만 추가하므로 위 순서대로 먼저 Jazzy를 읽는다. 빌드할 때 연결한 underlay까지 한 번에 읽으려면 워크스페이스의 `install/setup.bash`를 사용한다.

## 4. C++ 패키지

```bash
cd ~/ros2_ws/src
ros2 pkg create study_cpp --build-type ament_cmake --license Apache-2.0 --dependencies rclcpp std_msgs
```

`src/study_cpp/src/talker.cpp`에 저장한다. Python 예제와 같은 `chatter` 토픽에 문자열을 보낸다.

```cpp
#include <chrono>
#include <memory>

#include "rclcpp/rclcpp.hpp"
#include "std_msgs/msg/string.hpp"

int main(int argc, char* argv[]) {
    rclcpp::init(argc, argv);
    auto node = std::make_shared<rclcpp::Node>("study_cpp_talker");
    auto publisher = node->create_publisher<std_msgs::msg::String>("chatter", 10);
    auto timer = node->create_wall_timer(std::chrono::seconds(1), [publisher]() {
        std_msgs::msg::String message;
        message.data = "hello from C++";
        publisher->publish(message);
    });
    rclcpp::spin(node);
    rclcpp::shutdown();
}
```

생성된 `CMakeLists.txt`에 `rclcpp`와 `std_msgs`의 `find_package` 설정이 있는지 확인한다. 그 아래, `ament_package()` 위에 실행 파일과 설치 경로를 추가한다.

```cmake
add_executable(talker src/talker.cpp)
ament_target_dependencies(talker rclcpp std_msgs)
install(TARGETS talker DESTINATION lib/${PROJECT_NAME})
```

`~/ros2_ws`에서 `colcon build --symlink-install --packages-select study_cpp`로 빌드한다. 실행 터미널에서 변경한 overlay를 다시 읽고 `ros2 run study_cpp talker`를 실행한다. 같은 환경을 읽은 다른 터미널에서 `ros2 topic echo /chatter`로 메시지를 확인할 수 있다. `ros2 run`이 이 실행 파일을 찾는 경로는 `lib/study_cpp`다. [ROS 2 Jazzy C++ 발행자 예제](https://docs.ros.org/en/jazzy/Tutorials/Beginner-Client-Libraries/Writing-A-Simple-Cpp-Publisher-And-Subscriber.html).

## 5. 실행 파일을 찾지 못할 때

```bash
colcon list
ros2 pkg prefix study_nodes
ros2 pkg executables study_nodes
```

`ros2 pkg prefix`가 예전 워크스페이스를 가리키면 새 터미널에서 Jazzy와 사용할 overlay를 순서대로 읽는다. 올바른 패키지 경로가 나오는데 `ros2 pkg executables`에 `talker`가 없으면 Python에서는 `console_scripts`와 `setup.cfg`, C++에서는 `install(TARGETS ...)`와 빌드 로그를 확인한다.

메시지가 들어오지 않을 때는 [ROS 2 CLI로 토픽·서비스·액션 점검](/blog/ros2-communication-cli)의 QoS 확인 절차를 따른다.
